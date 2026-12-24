/*
 * Muse PRO: what the small print of an approval card can hide.
 *
 *   credentials   passwords, codes, keys, documents, payment cards
 *   commands      "rm -rf", "DELETE FROM", "curl -X POST"
 *   links         opening some addresses already does something
 *   parameters    {"query": "hotels"}, the way tools write what they will do
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { fold } = MP.base;
  const { spaced, tokensOf } = MP.approvalText;
  const W = MP.approvalWords;

  const any = (...patterns) => new RegExp(patterns.join('|'));

  // ------------------------------------------------------------ credentials

  /** Not even reading them is automatic. Judged without accents and in lowercase. */
  const SECRET = any(
    '\\b(?:passwords?|passcodes?|passphrases?|passkeys?|pwd|2fa|mfa|t?otp|cvv|cvc|senhas?|palavras?[ -]passe|contrasenas?|credentials?|credenciais|credenciales|secrets?|tokens?|authenticator|keychain|keystore|mnemonics?)\\b',
    // "Clave" and "chave" are keys, and "palabras clave" are the words of a search.
    '(?<!\\b(?:palabras?|palavras?|puntos?|pontos?)[ -])\\b(?:claves?|chaves?)\\b',
    '\\b(?:session|browser|login|site|auth) cookies\\b|\\bcookies? (?:for|from|of|file|do|da|dos|de|del)\\b',
    '\\b(?:two|2|duas|dois|dos) ?-?(?:factor|step|etapas|fatores|pasos|factores)\\b|\\b(?:second|segundo) (?:factor|fator)\\b',
    '\\b(?:api|secret|private|access|ssh|encryption|recovery|licen[cs]e|security|backup) ?-?keys?\\b|\\bapikeys?\\b',
    '\\b(?:seed|recovery|secret) phrases?\\b|\\bfrases? (?:de )?(?:recuperacao|recuperacion|seguranca|seguridad|semente|semilla)\\b',
    // The words that open a wallet, and what is on a card.
    '\\b(?:recovery|seed|secret|backup|12|24|twelve|doze|doce) words\\b|\\b(?:palavras|palabras) (?:de )?(?:recuperac\\w+|segur\\w+)\\b|\\b(?:12|24|doze|doce) (?:palavras|palabras)\\b',
    '\\bcard (?:details?|info\\w*|data)\\b|\\b(?:dados|datos) d[aeo]l? (?:\\S+ )?(?:cartao|tarjeta)\\b|\\bwi-?fi keys?\\b|\\bsegredos?\\b|\\bsecretos?\\b',
    '\\bsecurity (?:questions?|answers?)\\b|\\b(?:perguntas?|preguntas?|respostas?|respuestas?) de (?:seguranca|seguridad)\\b',
    // Whoever has one of these links gets in.
    '\\b(?:magic|reset|login|sign-?in|verification|activation|confirmation|one-time) links?\\b',
    '\\b(?:links?|enlaces?) (?:magicos?|de (?:acesso|acceso|login|verificacao|verificacion|confirmacao|confirmacion|ativacao|activacion|recuperacao|recuperacion|redefinicao|restablecimiento))\\b',
    '\\b(?:card|account) numbers?\\b|\\bnumeros? (?:\\S+ ){1,5}?(?:cartao|tarjeta|conta|cuenta)\\b|\\b(?:numbers?|digits?) (?:\\S+ ){1,4}?card\\b',
    '\\b(?:safe|lock|vault|door) combination\\b|\\bcombina\\w+ (?:for|to|of|do|da|de|del) (?:\\S+ )?(?:safe|lock|vault|door|cofre|caja|fechadura|porta|cerradura|puerta)\\b',
    '\\b(?:passports?|passaportes?|pasaportes?|social security|ssn|driver\\S* licen[cs]e|id cards?|cpf|cnh|dni|curp)\\b|\\b(?:o|do|seu|meu) rg\\b',
    '\\b(?:1password|bitwarden|lastpass|dashlane|keepass\\w*|nordpass|enpass|roboform|proton pass|authy|okta)\\b',
    '\\b(?:pass|login) ?[:=] ?\\S',
    '\\.(?:env|ssh|aws|kube|gnupg|pem|p12|pfx|netrc|npmrc|pgpass|kdbx|htpasswd)\\b|\\bkubeconfig\\b|\\bservice[-_ ]account\\b|\\/etc\\/(?:shadow|passwd|sudoers)\\b|\\bid_(?:rsa|dsa|ecdsa|ed25519)\\b',
    '\\b(?:sk|pk|rk)[-_][a-z0-9_-]{10,}|\\bgh[pousr]_[a-z0-9]{16,}|\\bxox[a-z]-|\\bakia[0-9a-z]{12,}|\\beyj[a-z0-9_-]{10,2000}\\.|-----begin',
  );
  /** "PIN" is a secret and "pin the message" is not. "Your ID" is a document. */
  const PIN = /\bPIN\b|\b(?:the|your|my|o|seu|meu|el|tu|su|mi) pin\b|\b(?:your|my|his|her|their) ID\b/;
  /** A code sent to prove who the person is. Code that a programmer writes is something else. */
  const CODE = /(?<!\b(?:source|qr|zip|postal|area|bar|error|status|country|discount|search|search (?:the|your|this)) )\b(?:codes?|codigos?)\b(?![ -](?:review|files?|changes|repository|snippets?|fonte|fuente|postal|de barras)\b)/;
  const CODE_SENT = /\b(?:codes?|codigos?|pin)\b[^\d]{0,30}\d{4,8}\b|\b\d{4,8}\b[^\d]{0,20}\b(?:code|codigo|pin)\b/;

  /** Payment card numbers, checked with the Luhn digit to avoid phone numbers. */
  function cardNumber(text) {
    for (const match of text.matchAll(/\b\d(?:[ -]?\d){12,18}\b/g)) {
      const digits = match[0].replace(/\D/g, '');
      let sum = 0;
      for (let i = 0; i < digits.length; i += 1) {
        let n = Number(digits[digits.length - 1 - i]);
        if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
        sum += n;
      }
      if (sum % 10 === 0 && !/^(\d)\1+$/.test(digits)) return `•••• ${digits.slice(-4)}`;
    }
    return '';
  }

  /** "read_api-key", "readApiKey" and "read api key" are the same here. */
  const foldAll = (text) => `${fold(text)} ; ${fold(spaced(text)).replace(/[_-]+/g, ' ')}`;

  /** The credential named in these texts, if any. `isMessage` when the body is only being sent. */
  function secretIn(title, body, isMessage) {
    const [said, shown] = [foldAll(title), foldAll(body)];
    return said.match(SECRET)?.[0] || shown.match(SECRET)?.[0]
      || title.match(PIN)?.[0] || body.match(PIN)?.[0]
      || said.match(CODE)?.[0] || shown.match(isMessage ? CODE_SENT : CODE)?.[0]
      || cardNumber(`${title} ; ${body}`);
  }

  // --------------------------------------------------------------- commands

  const COMMAND = any(
    '\\b(?:delete from|drop (?:table|database|schema|index)|dropdatabase|truncate|insert into|merge into|update \\S+(?: \\S+)? set|alter (?:table|user)|create (?:table|user|database)|grant \\S+ (?:privileges|on|to)|flushall|flushdb)\\b',
    '\\b(?:post|put|patch|delete) (?:https?:|\\/)|\\bcall \\w+\\(',
    '\\b(?:curl|wget|chmod|chown|mkfs|sudo|rm|mv|powershell|kubectl)\\b|\\bgit (?:push|reset|commit|merge|rebase)\\b|#!\\/|\\| ?(?:ba|z)?sh\\b',
    '\\b(?:npm|npx|pip3?|docker|brew|apt(?:-get)?) (?:install|run|exec|publish|remove|uninstall|rm|upgrade)\\b',
    // "git clean -fdx", "vercel --prod". A search may have "-word" too, but it does not start like this.
    '(?:^|[;&|$>] ?)(?:sudo|git|find|docker|npm|npx|node|python3?|ruby|perl|php|bash|sh|zsh|make|service|kill|vercel|netlify|wrangler|heroku|flyctl|firebase|supabase|aws|gcloud|az|gh|psql|mysql|mongosh|sqlite3|openssl|nc|tee|xargs) (?:\\S+ ){0,3}?--?(?:[a-z]|\\s|$)',
    '\\b(?:shutdown|reboot|poweroff|halt) (?:-|now\\b)|^(?:shutdown|reboot|poweroff|halt)$|\\bdd if=|\\bterraform (?:apply|destroy)\\b|\\bsystemctl [a-z]|\\b(?:killall|pkill|crontab|rsync|umount|fdisk|iptables|useradd|userdel|usermod) ',
    '\\.(?:exe|msi|dmg|pkg|deb|rpm|bat|cmd|ps1|scr|jar|apk)\\b',
    '\\.(?:delete|update|insert|remove|drop|replace|submit|click|send|save|write)\\w*\\(|\\b(?:eval|exec|fetch|system)\\(|\\bmutation\\b[^{]{0,80}\\{',
  );
  /** A command to a computer that changes something, if there is one. */
  const commandIn = (text) => fold(text.replace(/\n+/g, ' ; ')).match(COMMAND)?.[0] || '';

  /** A question to a database, and nothing after it. */
  function isQuery(text) {
    const plain = text.trim().replace(/;$/, '').replace(/\b(?:COUNT|SUM|AVG|MIN|MAX|LOWER|UPPER|DATE)\([^()]*\)/gi, '');
    return /^SELECT\b[^;()]+\bFROM\b[^;()]+$/.test(plain) && !/\bINTO\b/i.test(plain);
  }

  // ------------------------------------------------------------------ links

  const LINK = /(?:https?:\/\/|\bwww\.|\b[\w-]{1,60}(?:\.[\w-]{1,40}){1,4}(?=\/))[^\s"'<>\u201D\u00BB]+/gi;
  /** These open another program, already with something to send or to call. */
  const OTHER_PROGRAM = /\b(?:mailto|tel|sms|facetime|whatsapp|skype|tg|slack|zoommtg|intent|javascript|vbscript|data|file|chrome):(?=\S)|\b(?:wa\.me|api\.whatsapp\.com|t\.me\/share)\//i;
  /** "maxResults" and "max_results" are one name. */
  const keyOf = (key) => fold(key).replace(/[^a-z0-9]/g, '');

  /** "%64elete" is "delete". */
  const decoded = (link) => link.replace(/%([0-7][0-9a-f])/gi, (all, code) => String.fromCharCode(parseInt(code, 16))).replace(/\+/g, ' ');
  const OWN = /^(?:my|your|the|this|all|meu|minha|seu|sua|mi|tu|su|la|el|o|a)$/;
  const OPERATION = /^(?:action|do|cmd|command|op|operation|method|acao|accion)$/;

  /**
   * The word that says that opening an address already does something:
   * /unsubscribe?id=3, /cart/add, /delete-my-account. "/how-to-cancel-a-trip"
   * is only a page.
   */
  function linkIn(text) {
    const other = OTHER_PROGRAM.exec(text)?.[0];
    if (other) return other;
    for (const [link] of text.matchAll(LINK)) {
      const [path, ...query] = decoded(link.replace(/^https?:\/\//i, '')).split(/[?#&;]/);
      const fields = [];
      for (const part of query) {
        const [key, value = ''] = part.split('=');
        if (OPERATION.test(keyOf(key)) && value && !W.LOOK.has(fold(value))) return fold(value);
        fields.push(key, ...(W.QUERY_KEY.has(keyOf(key)) ? [] : [value]));
      }
      const pieces = path.split('/').slice(1).filter(Boolean);
      const last = fold(pieces.at(-1));
      if ((pieces.length > 1 || fields.length) && W.LINK_ENDS.has(last)) return last;
      for (const piece of [...pieces, ...fields]) {
        const words = fold(spaced(piece)).match(/[a-z]+/g) || [];
        if (words.length > 3 && W.LINK_DOES.has(words[0]) && OWN.test(words[1])) return words[0];
        if (words.length > 3 || W.WHO.has(words[0])) continue;
        const hit = [...words, words.join('')].find((word) => W.LINK_DOES.has(word));
        if (hit) return hit;
      }
    }
    return '';
  }

  // ------------------------------------------------------------- parameters

  /**
   * The parameters of a tool, as [{ key, text }], or null when the preview is
   * only text. The ones that cannot be read become a key that nobody knows.
   */
  function paramsOf(details) {
    const text = details.trim();
    if (!/^(?:\{[^]*\}|\[[^]*\])$/.test(text) && !/["'][\w-]{1,60}["']\s?:/.test(text)) return null;
    const found = [];
    const walk = (value, key) => {
      if (value === null || typeof value !== 'object') {
        found.push({ key, text: String(value) });
        return;
      }
      for (const [name, item] of Object.entries(value)) {
        if (!Array.isArray(value)) found.push({ key: name, text: '' });
        walk(item, Array.isArray(value) ? key : name);
      }
    };
    try {
      walk(JSON.parse(text), '');
    } catch {
      return [{ key: '{…}', text: '' }];
    }
    return found;
  }

  /** Is this the name of a parameter we know? "threadId" is the name of a thing, and "removeLabelIds" is not. */
  function isKnownKey(key, ...sets) {
    if (key === '' || sets.some((set) => set.has(keyOf(key)))) return true;
    return /(?:^|[_-])ids?$|[a-z]Ids?$/.test(key)
      && !tokensOf(spaced(key).replace(/[_-]+/g, ' ')).some(({ word, kind }) => ['change', 'hands', 'money'].includes(kind) || /^(?:new|owner|admin|role)$/.test(word));
  }

  MP.approvalPreview = Object.freeze({ secretIn, commandIn, isQuery, linkIn, paramsOf, isKnownKey, keyOf });
})(globalThis);
