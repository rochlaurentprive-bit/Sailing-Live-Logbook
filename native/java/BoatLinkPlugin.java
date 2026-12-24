package com.carnetdebord.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;
import android.os.Handler;
import android.media.AudioAttributes;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.InputStream;
import java.io.OutputStream;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;

/**
 * Lecture directe du YDWG-02 (Yacht Devices) en TCP.
 * - la connexion passe par le Wi-Fi du boîtier même s'il n'a pas Internet (le réseau mobile reste utilisé pour la météo)
 * - les lignes « RAW » reçues sont envoyées à l'appli (événement "lines")
 * - reconnexion automatique
 */
@CapacitorPlugin(
        name = "BoatLink",
        permissions = {@Permission(strings = {Manifest.permission.POST_NOTIFICATIONS}, alias = "notifications")}
)
public class BoatLinkPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Object lock = new Object();
    private volatile boolean running = false;
    private volatile Network wifi = null;
    private volatile Socket socket = null;
    private Thread worker = null;
    private ConnectivityManager.NetworkCallback netCb = null;
    private String host = "192.168.4.1";
    private int port = 1456;

    /** Vibration directe (usage « alarme » : fonctionne même si le retour tactile système est coupé). */
    /* ----- cartes MBTiles de l'utilisateur : accès gardé au fichier d'origine (pas de recopie), lu par morceaux ----- */
    private final ExecutorService mbtIo = Executors.newSingleThreadExecutor();
    private final java.util.HashMap<String, android.os.ParcelFileDescriptor> mbtOpen = new java.util.HashMap<>();   // utilisé seulement sur mbtIo

    @PluginMethod
    public void mbtPick(PluginCall call) {
        android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "mbtPicked");
    }

    @ActivityCallback
    private void mbtPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        android.content.Intent data = result.getData();
        android.net.Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != android.app.Activity.RESULT_OK || uri == null) { call.resolve(new JSObject()); return; }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException e) {
            // fournisseur sans accès durable : la carte devra être ajoutée à nouveau après un redémarrage
        }
        String name = uri.getLastPathSegment();
        try (android.database.Cursor c = getContext().getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
        } catch (Exception e) {
            // nom indisponible : on garde la fin de l'adresse
        }
        JSObject o = new JSObject();
        o.put("id", uri.toString());
        o.put("name", name);
        call.resolve(o);
    }

    private java.nio.channels.FileChannel mbtChannel(String id) throws Exception {
        android.os.ParcelFileDescriptor p = mbtOpen.get(id);
        if (p == null) {
            p = getContext().getContentResolver().openFileDescriptor(android.net.Uri.parse(id), "r");
            if (p == null) throw new java.io.FileNotFoundException("fichier introuvable");
            mbtOpen.put(id, p);
        }
        return new java.io.FileInputStream(p.getFileDescriptor()).getChannel();   // lecture à position donnée : rien à refermer ici
    }

    @PluginMethod
    public void mbtStat(final PluginCall call) {
        final String id = call.getString("id", "");
        mbtIo.execute(() -> {
            try {
                JSObject o = new JSObject();
                o.put("size", mbtChannel(id).size());
                call.resolve(o);
            } catch (Exception e) {
                call.reject("fichier à rouvrir");
            }
        });
    }

    @PluginMethod
    public void mbtRead(final PluginCall call) {
        final String id = call.getString("id", "");
        final long offset = call.getData().optLong("offset", -1);   // optLong : au-delà de 2 Go aussi
        final int length = call.getData().optInt("length", -1);
        if (offset < 0 || length < 0 || length > 1048576) { call.reject("lecture refusée"); return; }
        mbtIo.execute(() -> {
            try {
                java.nio.channels.FileChannel ch = mbtChannel(id);
                java.nio.ByteBuffer buf = java.nio.ByteBuffer.allocate(length);
                while (buf.hasRemaining()) if (ch.read(buf, offset + buf.position()) < 0) break;
                JSObject o = new JSObject();
                o.put("data", android.util.Base64.encodeToString(buf.array(), 0, buf.position(), android.util.Base64.NO_WRAP));
                call.resolve(o);
            } catch (Exception e) {
                call.reject("lecture impossible");
            }
        });
    }

    @PluginMethod
    public void mbtRelease(final PluginCall call) {
        final String id = call.getString("id", "");
        mbtIo.execute(() -> {
            try {
                android.os.ParcelFileDescriptor p = mbtOpen.remove(id);
                if (p != null) p.close();
                getContext().getContentResolver().releasePersistableUriPermission(android.net.Uri.parse(id), android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception e) {
                // accès déjà retiré
            }
            call.resolve();
        });
    }

    /** Barres du système : fond de la fenêtre (visible derrière elles avec Capacitor 7) et icônes sombres sur thème clair. */
    @PluginMethod
    public void systemBars(PluginCall call) {
        final String color = call.getString("color", "#0A1316");
        final boolean light = call.getBoolean("light", false);
        getActivity().runOnUiThread(() -> {
            try {
                int c = android.graphics.Color.parseColor(color);
                android.view.Window w = getActivity().getWindow();
                w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(c));
                androidx.core.view.WindowInsetsControllerCompat bars = androidx.core.view.WindowCompat.getInsetsController(w, w.getDecorView());
                bars.setAppearanceLightStatusBars(light);
                bars.setAppearanceLightNavigationBars(light);
                w.setStatusBarColor(c);   // sans effet à partir d'Android 15
                if (Build.VERSION.SDK_INT >= 26) w.setNavigationBarColor(c);
                call.resolve();
            } catch (Exception e) {
                call.reject("systemBars : " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        try {
            Context c = getContext();
            Vibrator v;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                v = vm.getDefaultVibrator();
            } else {
                v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v == null || !v.hasVibrator()) {
                call.reject("pas de vibreur sur cet appareil");
                return;
            }
            int ms = call.getInt("duration", 30);
            org.json.JSONArray arr = call.getArray("pattern");
            VibrationEffect fx;
            if (arr != null && arr.length() > 0) {
                long[] pat = new long[arr.length()];
                for (int i = 0; i < pat.length; i++) pat[i] = arr.optLong(i, 0);
                fx = VibrationEffect.createWaveform(pat, -1);
            } else {
                int amp = call.getInt("amplitude", -1);
                fx = VibrationEffect.createOneShot(Math.max(1, ms), (amp > 0 && v.hasAmplitudeControl()) ? Math.min(255, amp) : VibrationEffect.DEFAULT_AMPLITUDE);
            }
            AudioAttributes aa = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            v.vibrate(fx, aa);
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("vibrate : " + e.getMessage());
        }
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifCallback");
        } else {
            call.resolve();
        }
    }

    @PermissionCallback
    private void notifCallback(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = call.getBoolean("on", true);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void connect(PluginCall call) {
        stopInternal();
        host = call.getString("host", "192.168.4.1");
        Integer p = call.getInt("port", 1456);
        port = p == null ? 1456 : p;
        Context ctx = getContext();
        Intent svc = new Intent(ctx, BoatService.class);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(svc);
        else ctx.startService(svc);
        requestWifi();
        running = true;
        worker = new Thread(this::loop, "boatlink");
        worker.start();
        call.resolve();
    }

    // ---- Émission RAW vers la passerelle (pilote automatique) : mêmes règles que mac/rawsend.js ----
    // Format : « 19F51323 01 02 » (identifiant CAN en 8 chiffres hexa, puis 1 à 8 octets), une trame par ligne, CR LF à l'envoi.
    private static final Pattern RAW_LINE = Pattern.compile("^[0-9A-Fa-f]{8}(?: [0-9A-Fa-f]{2}){1,8}$");
    private static final int TX_MAX_CHARS = 2048;
    private static final int TX_MAX_LINES = 32;
    private static final int TX_RATE = 20;          // trames par seconde, au maximum
    private final ArrayDeque<Long> txStamps = new ArrayDeque<>();
    private final ExecutorService txExec = Executors.newSingleThreadExecutor();   // un seul fil : ordre des envois conservé, aucune E/S réseau sur le fil principal

    /** Limiteur de débit : true si n trames de plus restent sous TX_RATE par seconde (et les compte), sinon false. */
    private synchronized boolean txAllow(int n) {
        long t = System.currentTimeMillis();
        while (!txStamps.isEmpty() && t - txStamps.peekFirst() >= 1000) txStamps.pollFirst();
        if (txStamps.size() + n > TX_RATE) return false;
        for (int i = 0; i < n; i++) txStamps.addLast(t);
        return true;
    }

    /**
     * Écrit des lignes RAW sur la socket TCP déjà ouverte vers la passerelle. Argument : data (texte, lignes séparées par CRLF ou LF).
     * Succès : { ok:true, lines:n, bytes:n }. Refus (reject) : format invalide, trop de trames, débit dépassé, liaison fermée, échec d'écriture.
     * Seule la liaison TCP existe dans ce plugin : pas d'envoi UDP (la passerelle n'est lue qu'en TCP).
     */
    @PluginMethod
    public void send(final PluginCall call) {
        final String text = call.getString("data");
        if (text == null || text.length() == 0 || text.length() > TX_MAX_CHARS) {
            call.reject("envoi refusé : longueur invalide");
            return;
        }
        String[] parts = text.split("\n", -1);
        final List<String> lines = new ArrayList<>();
        for (String raw : parts) {
            String l = raw.endsWith("\r") ? raw.substring(0, raw.length() - 1) : raw;
            lines.add(l);
        }
        while (!lines.isEmpty() && lines.get(lines.size() - 1).isEmpty()) lines.remove(lines.size() - 1);
        if (lines.isEmpty()) {
            call.reject("envoi refusé : aucune trame");
            return;
        }
        if (lines.size() > TX_MAX_LINES) {
            call.reject("envoi refusé : trop de trames (" + TX_MAX_LINES + " au plus)");
            return;
        }
        final StringBuilder out = new StringBuilder();
        for (String l : lines) {
            if (!RAW_LINE.matcher(l).matches()) {
                call.reject("envoi refusé : trame hors format RAW (« IDENTIFIANT 00 11 … », 1 à 8 octets hexa)");
                return;
            }
            out.append(l.toUpperCase()).append("\r\n");
        }
        final int n = lines.size();
        try {
            txExec.execute(() -> {
                Socket s;
                synchronized (lock) {
                    s = socket;
                }
                if (s == null || s.isClosed() || !s.isConnected()) {
                    call.reject("liaison avec la passerelle fermée : rien envoyé");
                    return;
                }
                if (!txAllow(n)) {
                    call.reject("envoi refusé : débit maximal dépassé (" + TX_RATE + " trames par seconde)");
                    return;
                }
                try {
                    byte[] b = out.toString().getBytes("US-ASCII");
                    OutputStream os = s.getOutputStream();
                    os.write(b);
                    os.flush();
                    JSObject r = new JSObject();
                    r.put("ok", true);
                    r.put("lines", n);
                    r.put("bytes", b.length);
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject("écriture impossible : " + e.getMessage());
                }
            });
        } catch (Exception e) {
            call.reject("envoi impossible : " + e.getMessage());
        }
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        stopInternal();
        getContext().stopService(new Intent(getContext(), BoatService.class));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        stopInternal();
        txExec.shutdownNow();
        super.handleOnDestroy();
    }

    private void requestWifi() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkRequest req = new NetworkRequest.Builder()
                    .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build();
            netCb = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    wifi = network;
                }

                @Override
                public void onLost(Network network) {
                    if (network.equals(wifi)) wifi = null;
                }
            };
            cm.requestNetwork(req, netCb);
        } catch (Exception e) {
            netCb = null;
        }
    }

    private void stopInternal() {
        running = false;
        synchronized (lock) {
            if (socket != null) {
                try {
                    socket.close();
                } catch (Exception ignored) {
                }
                socket = null;
            }
        }
        if (worker != null) {
            worker.interrupt();
            worker = null;
        }
        if (netCb != null) {
            try {
                ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
                cm.unregisterNetworkCallback(netCb);
            } catch (Exception ignored) {
            }
            netCb = null;
        }
        wifi = null;
    }

    private void emit(final String event, final JSObject data) {
        main.post(() -> notifyListeners(event, data));
    }

    private void status(String state, String msg) {
        JSObject o = new JSObject();
        o.put("state", state);
        o.put("msg", msg);
        emit("status", o);
    }

    private String lastErr = null;

    private static String hex(byte[] b, int len) {
        StringBuilder h = new StringBuilder();
        for (int i = 0; i < Math.min(len, 48); i++) h.append(String.format("%02X ", b[i]));
        return h.toString().trim();
    }

    private void stats(long bytes, String hex, String hexFirst) {
        JSObject o = new JSObject();
        o.put("bytes", bytes);
        o.put("hex", hex);
        o.put("hexFirst", hexFirst);
        emit("stats", o);
    }

    private void flush(StringBuilder out) {
        if (out.length() == 0) return;
        JSObject o = new JSObject();
        o.put("data", out.toString());
        out.setLength(0);
        emit("lines", o);
    }

    private void loop() {
        long backoff = 1000;
        while (running) {
            Socket s = null;
            try {
                status("connecting", host + ":" + port);
                // on laisse 4 s à Android pour nous donner le réseau Wi-Fi du boîtier
                long t0 = System.currentTimeMillis();
                while (running && wifi == null && System.currentTimeMillis() - t0 < 4000) Thread.sleep(200);
                Network n = wifi;
                s = (n != null) ? n.getSocketFactory().createSocket() : new Socket();
                s.connect(new InetSocketAddress(host, port), 5000);
                s.setSoTimeout(5000);
                synchronized (lock) {
                    socket = s;
                }
                status("connected", n != null ? "Wi-Fi du bateau" : "réseau par défaut");
                backoff = 1000;

                try {
                    status("connected", "local " + s.getLocalSocketAddress() + " → " + s.getRemoteSocketAddress());
                } catch (Exception ignored) {
                }
                InputStream in = s.getInputStream();
                byte[] buf = new byte[4096];
                long totalBytes = 0;
                long lastStats = 0;
                String hexFirst = null;
                StringBuilder pending = new StringBuilder();
                StringBuilder out = new StringBuilder();
                long lastFlush = 0;
                long lastData = System.currentTimeMillis();
                while (running) {
                    int len;
                    try {
                        len = in.read(buf);
                    } catch (SocketTimeoutException e) {
                        flush(out);
                        if (System.currentTimeMillis() - lastData > 60000) break;   // bus silencieux depuis 1 min : on reconnecte
                        continue;
                    }
                    if (len < 0) break;
                    long now = System.currentTimeMillis();
                    lastData = now;
                    totalBytes += len;
                    if (hexFirst == null) hexFirst = hex(buf, len);
                    if (now - lastStats > 1000) {
                        lastStats = now;
                        stats(totalBytes, hex(buf, len), hexFirst);
                    }
                    pending.append(new String(buf, 0, len, "US-ASCII"));
                    if (pending.length() > 16384) pending.setLength(0);   // flux sans fin de ligne (binaire) : on évite de grossir sans limite
                    int idx;
                    while ((idx = pending.indexOf("\n")) >= 0) {
                        out.append(pending, 0, idx).append('\n');
                        pending.delete(0, idx + 1);
                    }
                    if (now - lastFlush > 200 || out.length() > 6000) {
                        flush(out);
                        lastFlush = now;
                    }
                }
                flush(out);
            } catch (InterruptedException e) {
                break;
            } catch (Exception e) {
                // échec de connexion ou coupure : on réessaie ci-dessous
                lastErr = e.getClass().getSimpleName() + ": " + e.getMessage();
            } finally {
                synchronized (lock) {
                    socket = null;
                }
                if (s != null) {
                    try {
                        s.close();
                    } catch (Exception ignored) {
                    }
                }
            }
            if (!running) break;
            status("disconnected", lastErr != null ? lastErr : "nouvelle tentative…");
            lastErr = null;
            try {
                Thread.sleep(backoff);
            } catch (InterruptedException e) {
                break;
            }
            backoff = Math.min(backoff * 2, 10000);
        }
    }
}
