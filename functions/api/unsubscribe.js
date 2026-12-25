// GET api/unsubscribe?t=<token> : deletes the subscription and shows a translated confirmation page.
const T = {
  en: ['You are unsubscribed', 'Your address has been deleted from the list. You will not be contacted again.', 'This link is not valid, or the address was already removed.', 'Back to the NOROHE site'],
  fr: ['Vous êtes désinscrit', 'Votre adresse a été supprimée de la liste. Vous ne serez plus contacté.', 'Ce lien n’est pas valide, ou l’adresse a déjà été supprimée.', 'Retour au site NOROHE'],
  nl: ['Je bent uitgeschreven', 'Je adres is van de lijst verwijderd. Je wordt niet meer gecontacteerd.', 'Deze link is ongeldig, of het adres is al verwijderd.', 'Terug naar de NOROHE-site'],
  de: ['Du bist abgemeldet', 'Deine Adresse wurde von der Liste gelöscht. Du wirst nicht mehr kontaktiert.', 'Dieser Link ist ungültig, oder die Adresse wurde schon entfernt.', 'Zurück zur NOROHE-Seite'],
  es: ['Te has dado de baja', 'Tu dirección se ha borrado de la lista. No volveremos a escribirte.', 'Este enlace no es válido, o la dirección ya se había borrado.', 'Volver al sitio de NOROHE'],
  da: ['Du er afmeldt', 'Din adresse er slettet fra listen. Du bliver ikke kontaktet igen.', 'Linket er ikke gyldigt, eller adressen er allerede fjernet.', 'Tilbage til NOROHE-siden'],
  sv: ['Du är avregistrerad', 'Din adress har tagits bort från listan. Du kommer inte att kontaktas igen.', 'Länken är inte giltig, eller så är adressen redan borttagen.', 'Tillbaka till NOROHE:s webbplats'],
  nb: ['Du er avmeldt', 'Adressen din er slettet fra listen. Du blir ikke kontaktet igjen.', 'Lenken er ikke gyldig, eller adressen er allerede fjernet.', 'Tilbake til NOROHE-nettstedet'],
  fi: ['Tilaus on peruttu', 'Osoitteesi on poistettu listalta. Sinuun ei oteta enää yhteyttä.', 'Linkki ei kelpaa, tai osoite on jo poistettu.', 'Takaisin NOROHE-sivustolle'],
  it: ['Iscrizione annullata', 'Il tuo indirizzo è stato cancellato dalla lista. Non verrai più contattato.', 'Questo link non è valido, o l’indirizzo è già stato rimosso.', 'Torna al sito NOROHE'],
  el: ['Η εγγραφή σας ακυρώθηκε', 'Η διεύθυνσή σας διαγράφηκε από τη λίστα. Δεν θα λάβετε άλλο μήνυμα.', 'Ο σύνδεσμος δεν ισχύει ή η διεύθυνση έχει ήδη αφαιρεθεί.', 'Πίσω στον ιστότοπο NOROHE'],
  pt: ['A subscrição foi anulada', 'O seu endereço foi eliminado da lista. Não voltará a ser contactado.', 'Esta ligação não é válida ou o endereço já tinha sido removido.', 'Voltar ao site NOROHE']
};
const page = (lang, ok) => {
  if (!Object.hasOwn(T, lang)) lang = 'en';
  const t = T[lang];
  return new Response(`<!DOCTYPE html><html lang="${T[lang] ? lang : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>NOROHE</title><link rel="stylesheet" href="/css/site.css"></head><body><main class="legal"><div class="wrap"><h1>${ok ? t[0] : 'NOROHE'}</h1><p>${ok ? t[1] : t[2]}</p><p><a href="/${T[lang] && lang !== 'en' ? lang + '/' : ''}">${t[3]}</a></p></div></main></body></html>`,
    { status: ok ? 200 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
};
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  let lang = u.searchParams.get('lang') || (request.headers.get('Accept-Language') || 'en').slice(0, 2).toLowerCase();
  const t = u.searchParams.get('t') || '';
  const kv = env.NOROHE_KV;
  if (!kv || !/^[0-9a-f]{48}$/.test(t)) return page(lang, false);
  const subKey = await kv.get('tok:' + t);
  if (!subKey) return page(lang, false);
  try { const s = JSON.parse(await kv.get(subKey)); if (s && Object.hasOwn(T, s.lang)) lang = s.lang; } catch (e) { /* keep requested language */ }
  await kv.delete(subKey); await kv.delete('tok:' + t);
  return page(lang, true);
}
