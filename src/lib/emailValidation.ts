/**
 * Disposable / temporary email domain blacklist.
 * Add more domains as needed.
 */
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com","guerrillamail.com","guerrillamail.info","guerrillamail.biz",
  "guerrillamail.de","guerrillamail.net","guerrillamail.org","10minutemail.com",
  "10minutemail.net","10minutemail.org","tempmail.com","tempmail.net","tempmail.org",
  "temp-mail.org","temp-mail.io","throwam.com","throwaway.email","maildrop.cc",
  "sharklasers.com","guerrillamailblock.com","grr.la","spam4.me","trashmail.at",
  "trashmail.com","trashmail.io","trashmail.me","trashmail.net","dispostable.com",
  "fakeinbox.com","mailnull.com","spamgourmet.com","mailnesia.com","yopmail.com",
  "yopmail.fr","yopmail.pp.ua","cool.fr.nf","jetable.fr.nf","nospam.ze.tc",
  "nomail.xl.cx","mega.zik.dj","speed.1s.fr","courriel.fr.nf","moncourrier.fr.nf",
  "monemail.fr.nf","monmail.fr.nf","filzmail.com","discard.email","spamhereplease.com",
  "spamthisplease.com","throwam.com","throwit.us","discard.email","despam.it",
  "mailtemporaire.fr","jetable.net","jetable.org","jetable.com","jetable.pp.ua",
  "getairmail.com","wegwerfmail.de","wegwerfmail.net","wegwerfmail.org",
  "nowmymail.com","spamgoblin.com","spamevader.com","tempinbox.com","tempinbox.co.uk",
  "mailnew.com","spamfree24.org","spamfree24.de","spamfree24.info","spamfree24.eu",
  "meltmail.com","deadaddress.com","filzmail.com","tempmail.de","0-mail.com",
  "0815.ru","0815.su","0wnd.net","0wnd.org","10minutemail.de","20minutemail.com",
  "emailondeck.com","tempail.com","fakemailgenerator.com","mailpoof.com",
  "moakt.com","moakt.ws","mytemp.email","owlpic.com","spamgrap.com",
  "tempr.email","dispostable.com","mt2015.com","mt2016.com","bugmenot.com",
  "crazymailing.com","dispostable.com","fakeinbox.info","mailtemporaire.com",
  "spamgoblin.com","spoofmail.de","thrma.com","maildrop.cc","spamoff.de",
  "spamthisplease.com","throwit.us","trickmail.net","whyspam.me",
]);

export function isDisposableEmail(email: string): boolean {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return true;
  return DISPOSABLE_DOMAINS.has(domain);
}

export function validateEmailDomain(email: string): string | null {
  if (isDisposableEmail(email)) {
    return "Please use a real email address. Temporary/disposable emails are not allowed.";
  }
  return null;
}
