/*
 * Muse PRO: turns the text of an approval card into steps.
 *
 *   "Allow Nova to search your email and reply to Ana"
 *
 *   becomes   search  your email
 *             reply   to Ana
 *
 * Nothing is judged here. approvals.js does that. This file only makes sure
 * that whatever could be something to do ends up as the verb of a step, even
 * when it is a word nobody has seen before.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { bare, fold, visible } = MP.base;
  const W = MP.approvalWords;

  /** What each word is. A word that could be two things is the first one here. */
  const KINDS = new Map();
  for (const [kind, ...sets] of [
    ['look', W.LOOK], ['get', W.GET], ['use', W.USE], ['about', W.ABOUT], ['want', W.WANT],
    ['both', W.BOTH], ['plural', W.PLURAL],
    ['thing', W.OBJECT, W.THING, W.PERSON, W.GOODS, W.MONEY_NOUN, W.POWER], ['time', W.TIME],
    ['plain', W.PLAIN], ['adverb', W.ADVERB], ['near', W.NEAR], ['away', W.AWAY],
    ['the', W.ARTICLE], ['it', W.PRONOUN], ['in', W.PREPOSITION], ['to', W.TOWARD], ['and', W.AND], ['then', W.THEN],
    ['who', W.WHO], ['is', W.IS], ['agent', W.AGENT], ['allow', W.ALLOW], ['app', W.APP, W.SHOP],
    ['money', W.MONEY], ['hands', W.HANDS], ['change', W.CHANGE],
  ]) {
    for (const set of sets) for (const word of set) if (!KINDS.has(word)) KINDS.set(word, kind);
  }

  const DOES = new Set(['look', 'get', 'both', 'change', 'money', 'hands']);
  const isVerb = (word) => DOES.has(KINDS.get(word.toLowerCase()));

  // ------------------------------------------------------- the text itself

  /**
   * What a page writes around a request. Taken out: it does not say what will be
   * done. Most of them have to open a block of the card: in "read the message and
   * approve the request", approving is something to do.
   */
  const FRAMES = [
    /(?<=^|\| )(?:approve|allow|authorize|confirm|aprovar|permitir|autorizar|confirmar|aprobar) (?:(?:this|the|a|esta|essa|este|esse|la) )?(?:action|request|step|acao|solicitacao|etapa|accion|solicitud|paso)(?= ?(?:$|[|:;,.!?]))/gi,
    /(?<=^|\| )(?:approval request|pedido de aprovacao|solicitacao de aprovacao|solicitud de aprobacion)\b/gi,
    /(?<=^|\| )(?:approval|permission|action|aprovacao|permissao|acao|aprobacion|permiso|accion) (?:needed|required|request|requested|necessaria|necessario|solicitada|pendente|necesaria|necesario|requerida|pendiente)\b/gi,
    /\b(?:waiting for|needs?|aguardando|esperando|precisa d[ea]|necesita) (?:(?:your|a|sua|tu|su) )?(?:approval|permission|ok|aprovacao|permissao|aprobacion|permiso)\b/gi,
  ];

  /** Expressions that work as one word. */
  const MERGES = [
    [/\be-?mail(s?)\b/gi, 'email$1'],
    [/\bto-do\b|\bto do(?= lists?\b)/gi, 'todo'],
    [/\bmeeting rooms?\b/gi, 'meeting'],
    // Ticking a box is not looking at it, and to check in is a commitment.
    [/\bcheck(?:s|ing)?[ -]?in\b/gi, 'checkin'],
    [/\bcheck(?:s|ing)?[ -]?out\b/gi, 'checkout'],
    [/\bcheck(?:s|ing)? (?:off|(?:\S+ ){0,6}?(?:check ?)?box(?:es)?|(?:all|every|each) (?:\S+ ){0,2}?(?:items?|tasks?|options?))\b/gi, 'click'],
    [/\b(?:log|sign)(?:s|ging|ing)?[ -]?(?:in|on|up)\b/gi, 'login'],
    [/\b(?:log|sign)(?:s|ging|ing)?[ -]?(?:out|off)\b/gi, 'logout'],
    [/\b(?:turn|switch)(?:s|ing)? (?:on|off)\b|\bopt[ -](?:in|out)\b/gi, 'toggle'],
    [/\bset(?:s|ting)?[ -]up\b/gi, 'set'],
    [/\btop(?:s|ping)?[ -]up\b/gi, 'topup'],
    [/\bpre-order(s?)\b/gi, 'preorder$1'],
    [/\blook(?:s|ing)?[ -]up\b/gi, 'lookup'],
    [/\bfind(?:s|ing)? out\b/gi, 'findout'],
    // "See if you can book a table" is to book it. "See that it is done" is to do it.
    [/\b(?:see|check|try|findout|ver|veja|vea|verificar|checar|conferir|comprobar) (?:if|whether|se|si) (?:(?:you|muse|it|he|she|they|we|voce|usted|ele|ela|el|ella) )?(?:can|could|consegue|consiga|pode|poderia|puede|puedes|podria|da pa?ra) /gi, ''],
    [/\bsee (?:to it )?that (?=\S+ (?:is|are|gets?)\b)|\bsee to it\b/gi, 'ensure '],
    [/\b(?:as well as|along with|in addition to|(?:bem|assim|asi) como|alem d[eo]|ademas de|junto co[mn])\b/gi, 'and'],
    [/\b(and|e|y) (?:so on|everything else|tudo o? ?mais|todo lo demas|etc)\b/gi, '$1 more'],
    [/\bopening hours\b/gi, 'hours'],
    [/\bque (?:viene|vem)\b/gi, 'next'],
    // In Spanish it is a date, and in Portuguese it is to close something.
    [/\b(las?|una) fechas?\b/gi, '$1 date'],
    [/\bfill(?:s|ing)? (?:in|out)\b/gi, 'fill'],
    [/\bget(?:s|ting)? rid of\b/gi, 'delete'],
    [/\bcall(?:s|ing)? (?=(?:\S+ ){0,3}?off\b)/gi, 'cancel '],
    [/\b(?:a|en) nombre de\b|\bem nome d[aeo]\b|\bin (?:the name of|(?:my|your|his|her|their|\S+['\u2019]s) name)\b/gi, 'behalf'],
    [/\bair quality\b|\bqualidade do ar\b|\bcalidad del aire\b/gi, 'weather'],
    [/\bsalas? de (?:reuniao|reunioes|reuniones|juntas)\b/gi, 'reuniao'],
    [/\b(?:house|home|burglar|car|security|fire|smoke) alarms?\b|\balarm[ae] d[aeo]l?(?: la)? (?:casa|carro|coche|loja|tienda|predio|edificio)\b/gi, 'security'],
    [/\bphone (?=numbers?\b)/gi, ''],
    [/\bdue dates?\b|\bdata de entrega\b|\bfecha (?:de entrega|limite)\b/gi, 'deadline'],
    [/\bwatch(?:es|ing)? (?=(?:\S+ ){0,3}?(?:videos?|clips?|episodes?|movies?)\b)/gi, 'view '],
    [/\btrack(?:s|ing)? (?=(?:\S+ ){0,3}?(?:packages?|parcels?|shipments?|flights?)\b)/gi, 'view '],
    [/\brastre(?:ar|ie|e) ((?:\S+ ){0,3}?)(?:encomendas?|pedidos?)\b/gi, 'ver $1pacote'],
    [/\brastre(?:ar|ie|e) (?=(?:\S+ ){0,3}?(?:pacotes?|paquetes?|envios?|entregas?|voos?|vuelos?)\b)/gi, 'ver '],
    // In these, "card", "shopping", "budget", "ticket" and "tip" have nothing to do with paying.
    [/\bcard(?= (?:to|on|in|from) (?:the )?(?:board|list|column|done|doing|review|backlog)\b)/gi, 'task'],
    [/\b(?:cartao|tarjeta)(?= (?:ao|no|na|do|da|al|del|para|a|en) (?:(?:o|a|el|la) )?(?:quadro|tablero|lista|coluna|columna|feito|hecho)\b)/gi, 'tarefa'],
    [/\ba tip (?=about\b)|\btips (?=(?:about|for|on)\b)/gi, 'ideas '],
    [/\b(?:shopping|grocery|packing|reading|todo|task|wish) ?lists?\b/gi, 'checklist'],
    [/\blistas? d[aeo]s? (?:las? |los |el )?(?:compras?|super|supermercado|mercado|tarefas|tareas|pendientes|leitura|lectura|mala|maleta|viagem|viaje)\b/gi, 'checklist'],
    [/\b(?:budget|expenses?) (?=(?:sheet|spreadsheet|table|tab|doc|document|tracker)s?\b)/gi, ''],
    [/\b(planilha|tabela|aba|hoja|tabla) d[aeo]s? (?:gastos|despesas|orcamento|presupuesto)\b/gi, '$1'],
    [/\b((?:status|priority|title|description|assignee|estado|prioridade|prioridad|titulo) (?:of|d[aeo]l?)(?: the)?) ticket\b|\b(?:jira|linear|zendesk|support|github) ticket\b/gi, '$1 issue'],
    [/\bin order to\b/gi, 'to'],
    [/(?:\bwould|['\u2019]d) like to\b/gi, 'wants to'],
    [/\b(?:it|he|she|they|we|ele|ela|el|ella) (?=(?:wants?|needs?|will|would|can|may|quer|vai|precisa|pode|quiere|va|necesita|puede)\b)/gi, 'muse '],
    [/\b(?:authorize|autorizar) (?:(?:o|a) )?muse\b|\bmeta ai\b/gi, 'muse'],
    [/\b(?:fazer|faca|hacer|haz|haga|dar) (?:um |un )?cli(?:c|que|ck)\b/gi, 'clicar'],
    [/\b(?:do|perform|run|make|conduct|fazer|realizar|efetuar|hacer|efectuar) (?:(?:a|an|uma|una) )?(?:(?:web|google|quick|new|internet|online|image|rapida|nova|nueva) )?(?:search|lookup|busca|pesquisa|busqueda)\b/gi, 'search'],
    [/\b(?:fazer|faca|hacer|haz|haga) (?:o |un |um )?(upload|download)(?: (?:de|do|da|dos|das|del))?\b/gi, '$1'],
    [/\blet (\S+) know\b/gi, 'tell $1'],
    // To the person who asked, telling is showing.
    [/\btell you\b/gi, 'show you'],
    // In Portuguese and in Spanish these look at things. In English, they buy and change them.
    [/\b(que (?:(?:o|a) )?\S+) procure\b/gi, '$1 busque'],
    [/\brevise (?=(?:el|los|las|tus?|sus?) )/gi, 'consulte '],
    // And these depend on what comes next: "collect the debt", "verify your account", "access the bank account".
    [/\b(?:collect(?:s|ing)?|colet(?:ar|e)|recopil(?:ar|e)|recolect(?:ar|e)) (?=(?:\S+ ){0,2}?(?:info|information|details|data|informacoes|dados|detalhes|informacion|datos|detalles)\b(?! (?:and|e|y) ))/gi, 'gather '],
    [/\bverif(?:y|ies|ying) (?=(?:\S+ ){0,2}?(?:availability|info|information|details|facts|sources?|hours|schedule|weather)\b)/gi, 'check '],
    [/\blearn(?:s|ing)? (?=(?:more )?about\b)/gi, 'read '],
    [/\b(?:go|navigate) to (?=the (?:\S+ )?(?:site|website|page)\b)/gi, 'visit '],
    [/\b(?:access(?:es|ing)?|acessar|acesse|load(?:s|ing)?|carregar|carregue) (?=(?:the|o|a) (?:site|website|page|pagina)\b)/gi, 'visitar '],
    [/\b(hotels?|places?|hoteis|hoteles|lugar|lugares) (?:to stay|para ficar|para quedarse)\b/gi, '$1'],
    [/\b(?:bancos?|bases?) de da(?:dos|tos)\b/gi, 'database'],
    [/\b(?:para|hacia) (?:baixo|cima|abajo|arriba)\b/gi, 'down'],
    [/\b(?:take|takes|taking|tirar|tomar|fazer|hacer|haga) (?:a |an |um |uma |una )?(?:screenshots?|print|captura)(?: d[ae](?: la)? (?:tela|pantalla))?\b/gi, 'view page'],
    // "How to cancel a trip" is a subject, not something that will be done.
    [/\b(?:how|where|what|things|places) to ([a-z]+)\b/gi, (all, verb) => (verb === 'do' || isVerb(verb) ? 'about' : all)],
    [/\b(?:como|onde|donde|que|(?:coisas|cosas|lugares) (?:para|que)) ([a-z]+[aei]r)\b/gi, (all, verb) => (isVerb(verb) ? 'sobre' : all)],
    [/\b(creat(?:e|es|ing)|open(?:s|ing)?|cri(?:ar|e)|abr(?:ir|a)|crear|cree) ((?:(?:a|an|um|uma|un|una|new|draft|nov[ao]|nuev[ao]) ){1,3})pull requests?\b/gi, '$1 $2issue'],
    // "List my bike for sale" is not reading a list.
    [/\blist(?:s|ing)?\b(?=.{0,80}?\b(?:for sale|marketplace|a venda|en venta)\b)/gi, 'publish'],
  ];

  /** "Approval request for Gmail". What comes next is a service, not what will be done. */
  const LABEL = /^(?:approval request|pedido de aprovacao|solicitacao de aprovacao|solicitud de aprobacion) (?:for|from|para|por|de|do|da|del) /i;

  /** "Allow Nova to ⁨send this message⁩?". Marks that draw nothing go around what will be done. */
  const MARKED = /^([^\u2066-\u2069]{1,90}?)\s*[\u2066-\u2068][^\u2066-\u2069]+\u2069[\s?!.]*$/u;
  const ASKS = /^[^\p{L}\p{N}]*(?:(?:allow|let|permit|authorize|permitir|autorizar|deixar|dejar) (?:que )?(?:(?:o|a|el|la) )?)?/iu;
  const WANTS = /^(\S+) (?:(?:wants|needs|is asking) to|quer|precisa|gostaria|quiere|necesita)(?= )/i;

  const NOT_A_NAME = new Set(['look', 'get', 'use', 'both', 'plural', 'thing', 'app', 'allow', 'want', 'money', 'hands', 'change', 'in', 'to']);
  const isJustName = (name) => {
    const words = fold(name).split(' ');
    return words[0] !== '' && words.length <= 4 && !words.some((word) => NOT_A_NAME.has(KINDS.get(word)));
  };

  /** Without the accent these would be another word: "dê" and "de", "pôr" and "por", "está" and "esta". */
  const ACCENTS = [
    [/(?<!\p{L})d[\u00E1\u00E9\u00EA](?:em|n|mos|is)?(?!\p{L})/giu, 'give'],
    [/(?<!\p{L})p\u00F4r(?!\p{L})/giu, 'poner'],
    [/(?<!\p{L})l\u00EA(?:em)?(?!\p{L})/giu, 'ler'],
    [/(?<!\p{L})v\u00EA(?:em)?(?!\p{L})/giu, 'ver'],
    [/(?<!\p{L})est(?:\u00E1[ns]?|\u00E3o)(?!\p{L})/giu, 'is'],
  ];

  /** A request in one line. Only a new block of the card is written as "|". */
  function flat(text) {
    const oneLine = (line) => bare(ACCENTS.reduce((result, [pattern, word]) => result.replace(pattern, word), line));
    return visible(text).normalize('NFKC').replace(/\|/g, ';').split('\n').map(oneLine).filter(Boolean).join(' | ');
  }

  /** "readApiKey" → "read Api Key", "getURLList" → "get URL List". */
  const spaced = (text) => text.replace(/([\p{Ll}\p{N}])(?=\p{Lu})/gu, '$1 ').replace(/(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$1 ');

  /**
   * The person gives the agent a name, and every request starts with it. It is
   * replaced with "Muse", so that "Nova" is not taken for something to do. When
   * the page did not tell the name, the way the site writes gives it away.
   */
  function unname(action, agent) {
    const text = flat(action);
    const [asks] = ASKS.exec(text);
    const rest = text.slice(asks.length);
    const marked = /\p{L}/u.test(asks) ? bare(MARKED.exec(action)?.[1]).slice(asks.length).replace(/ to$/i, '') : '';
    const name = [bare(agent), ...[marked, WANTS.exec(rest)?.[1] || ''].filter(isJustName)]
      .find((item) => item && rest.toLowerCase().startsWith(item.toLowerCase()) && !/^[\p{L}\p{N}]/u.test(rest.slice(item.length)));
    return name ? `${asks}Muse${rest.slice(name.length)}` : text;
  }

  /** The service in "Approval request for Gmail", or the whole label when it says something else. */
  function readLabel(label) {
    const text = flat(label);
    return LABEL.test(text) ? { service: text.replace(LABEL, ''), rest: '' } : { service: '', rest: text };
  }

  // ------------------------------------------------------------------ words

  const ENDINGS = 'com|org|net|io|ai|app|dev|edu|gov|info|br|mx|pt|uk|fr|tv|xyz|shop|store|site|online|blog|cloud'
    + '|pdf|docx?|xlsx?|pptx?|csv|txt|md|json|xml|html?|jpe?g|png|gif|webp|heic|svg|mp[34]|mov|wav|m4a|zip|js|ts|py';
  /** Quotes, links, addresses, paths and files only name things. Inches (27") are not quotes. */
  const ITEM = '(?<![\\p{L}\\p{N}])"(?=\\S)[^"]{1,300}(?<=\\S)"(?![\\p{L}\\p{N}])|\\u201C[^\\u201D]{1,300}\\u201D|\\u00AB[^\\u00BB]{1,300}\\u00BB'
    + '|https?:\\/\\/\\S+|\\bwww\\.\\S+|[\\w.%+-]{1,64}@[\\w-][\\w.-]{0,200}|(?<!\\w)@[\\w.]{1,64}'
    + '|(?<![\\p{L}\\p{N}])(?:~|\\.{1,2})?\\/[\\w.@+-][\\w.@+\\/-]{0,200}'
    + `|[\\w-]{1,80}(?:\\.[\\w-]{1,40}){0,4}\\.(?:${ENDINGS})(?:\\.[a-z]{2})?(?![\\p{L}\\p{N}])`;
  const TOKEN = new RegExp([
    `(?<item>${ITEM})`,
    '(?<number>\\d+(?:[.,:/-]\\d+)*(?:st|nd|rd|th|am|pm|h(?:\\d\\d)?|k|km|gb|mb|x)?(?![\\p{L}\\p{N}]))',
    "(?<word>[\\p{L}\\p{N}]+(?:['\\u2019]\\p{L}{1,3}(?!\\p{L}))?)",
    '(?<stop>[.!?;|\\u2022\\u00B7\\u25CF\\u25AA\\u2192\\u21D2])',
    '(?<colon>[:=])',
    // What comes after a dash, an arrow or an emoji, or in parentheses, can be one more thing to do.
    '(?<and>--+|(?<=\\s)-(?=\\s)|[^\\s\\p{L}\\p{N}\\p{M}\\p{Sc}"\'\\u2018\\u2019\\u201C\\u201D#@%_\\u00B0-])',
  ].join('|'), 'gu');

  const merge = (text) => MERGES.reduce((result, [pattern, word]) => result.replace(pattern, word), text);

  // ------------------------------------------------------------- free text

  /** One more thing to do can start here. */
  const ONE_MORE = new RegExp('\\s+(?=(?:and|or|then|but|plus|before|after|while|so|because|unless|until|e|ou|y|u|mas|pero|depois|antes|enquanto'
    + '|luego|despues|mientras|porque|hasta|ate)\\s|[&/(){}<>\\u2013\\u2014-])', 'i');
  const WORD = '[^\\s"|;,.:]+ ';
  const WRITTEN = '([^"|;,.:]{1,90})';
  const TO = '(?:to|as|para|como|a|em|en) ';
  const FIELD = '(?:name|title|status|priority|nome|titulo|nombre|estado|prioridade|prioridad) ';
  const free = (...parts) => new RegExp(`\\b(${parts.join('')})${WRITTEN}`, 'gi');
  /** "Rename it to Q3 plan", "change the title of the page to Trips". */
  const NAMING = [
    free('(?:rename|renombr(?:ar|e)|renome(?:ar|ie)) ', `(?:${WORD}){1,8}?`, TO),
    free('(?:change|set|cambi(?:ar|e)|mud(?:ar|e)|alter(?:ar|e)|troc(?:ar|que)|poner) (?:the |o |a |el |la )?', FIELD, `(?:${WORD}){0,8}?`, TO),
  ];
  /** "Set a reminder to pay the rent", "remind me to call the bank", "a list called Things to buy". */
  const REMINDING = [
    // Not "a chamada", which is a call.
    free('(?<!\\b(?:the|o|a|os|as|um|uma|el|la|los|las|un|una) )(?:called|named|titled|chamad[ao]s?|llamad[ao]s?) '),
    free('(?:create|add|new|cri(?:ar|e)|nov[ao]|cre(?:ar|e)|nuev[ao]) ', `(?:${WORD}){0,2}?`, '(?:reminder|event|note|lembrete|evento|nota|recordatorio) ?: '),
    free('(?:create|set|add|make|cri(?:ar|e)|defin(?:ir|a)|adicion(?:ar|e)|cre(?:ar|e)|pon(?:er|ga)|agreg(?:ar|ue)) ', `(?:${WORD}){0,3}?`,
      '(?:reminder|lembrete|recordatorio) ', '(?:(?:for|on|at) [^"|;,.:]{1,30}? )??', '(?:to|for|about|that|para|de|sobre) '),
    free('remind ', `(?:${WORD}){1,3}?`, '(?:to|about|that) '),
    free('(?:lembr(?:ar|e)|record(?:ar|e)|recuerd[ae])(?:me|te|nos)? ', `(?:${WORD}){0,3}?`, '(?:de|que|sobre) '),
  ];
  /** "Move the email to Receipts". Not to Trash, nor to Public, nor to Ana. */
  const MOVING = free('(?:mov(?:e|er|a)|muev[ae])', ` (?:${WORD}){1,6}?`, '(?:to|into|para|a) ');
  /** "Put oat milk on the grocery list", "save the address in your notes". */
  const LISTING = new RegExp('\\b((?:add|put|include|write|save|note|adicion(?:ar|e)|inclu(?:ir|a)|coloc(?:ar|que)|por|pon(?:er|ga)|agreg(?:ar|ue)|anad(?:ir|a)'
    + `|anot(?:ar|e)|escrev(?:er|a)|escrib(?:ir|a)|salv(?:ar|e)|guard(?:ar|e)) )${WRITTEN}( (?:to|on|in|into|na|no|nas|nos|a|en) (?:${WORD})?(?:checklist|notes|notas|calendar|calendario|agenda)\\b)`, 'gi');
  /** "Rename it to delete it later", "set the status to paid". */
  const hasVerb = (text) => fold(text).split(/[^a-z0-9]+/).some((word, i) => {
    const kind = KINDS.get(word);
    return ['money', 'hands', 'change'].includes(kind) || (i === 0 && ['look', 'get'].includes(kind));
  });
  const isWho = (text) => text.includes('@') || /^(?:\p{Lu}[\p{L}'\u2019-]*\s?)+$/u.test(text) || fold(text).split(' ').some((word) => W.PERSON.has(word));

  /**
   * What someone writes in a title, a list or a reminder can be any words, and
   * none of it will be done. This puts it between quotes, up to where one more
   * thing to do could start.
   */
  function quote(text) {
    /** Up to where one more thing to do could start, which may be right away. */
    const upToMore = (written) => (ONE_MORE.exec(` ${written}`)?.index === 0 ? '' : written.split(ONE_MORE)[0]);
    const asText = (isFree) => (all, before, written) => {
      const said = upToMore(written);
      return said && (isFree || !hasVerb(said)) ? `${before}"${said.trim()}"${written.slice(said.length)}` : all;
    };
    const named = NAMING.reduce((result, pattern) => result.replace(pattern, asText(false)), text);
    return REMINDING.reduce((result, pattern) => result.replace(pattern, asText(true)), named)
      .replace(MOVING, (all, before, written) => {
        const name = upToMore(written);
        const isDone = /^(?:done|feito|hecho|concluid[oa])$/.test(fold(name));
        const isPlace = /^\p{Lu}/u.test(name) && fold(name).split(' ').every((word) => KINDS.has(word) && !W.POWER.has(word));
        return isPlace && (isDone || !hasVerb(name)) ? `${before}"${name.trim()}"${written.slice(name.length)}` : all;
      })
      .replace(LISTING, (all, before, written, after) => (ONE_MORE.test(written) || isWho(written) ? all : `${before}"${written.trim()}"${after}`));
  }

  const GLUED = new RegExp(`${ITEM}|(?<glued>(?<![\\p{L}\\p{N}_])[\\p{L}\\p{N}_]*(?:_|[\\p{Ll}\\p{N}](?=\\p{Lu})|\\p{Lu}(?=\\p{Lu}\\p{Ll}))[\\p{L}\\p{N}_]*)`, 'gu');
  /** The name of a tool and nothing else: "gmail_search", "Allow Muse to use listFiles?". */
  const TOOL = /^((?:[^;|]{0,90}?\bMuse (?:to |(?:wants|needs) to |quer |quiere )?)?)(?:(?:use|usar) (?=\S*[a-z\d](?:[._/-]|[A-Z])))?((?!https?:|www\.)[^\s;|@"]+?)([\s?!.]*)$/;

  /**
   * Words with nothing between them. "listFiles" is the name of a tool, and
   * "Read the threadReply to Ana" are two blocks of the page.
   */
  function unglue(text) {
    const tool = text.length <= 200 && TOOL.exec(text);
    if (tool) {
      const parts = spaced(tool[2].replace(/[._/-]+/g, ' ')).trim().replace(/^API post (?=search$|database query$)/i, '')
        .replace(/\bpull (?=requests?\b)/gi, 'pull\u00A0').split(' ');
      // "calendar.events.list" and "gmail_send_message" say where first, and only then what will be done.
      const at = parts.findIndex(isVerb);
      if (at > 0) parts.push(...(at < parts.length - 1 ? ['in'] : []), ...parts.splice(0, at));
      return `${tool[1]}${parts.join(' ').replace('\u00A0', ' ')}${tool[3]}`;
    }
    return text.replace(GLUED, (whole, ...rest) => {
      if (!rest.at(-1).glued || KINDS.has(whole.toLowerCase())) return whole;
      const apart = spaced(whole.replace(/_+/g, ' ')).trim();
      const parts = apart.split(' ');
      // "check_in" and "checkIn" are one thing to do, wherever they are.
      if (whole.includes('_') || merge(apart) !== apart) return apart;
      // "iPhone" and "DoorDash" are names.
      const isName = /^\p{Ll}\p{Lu}/u.test(whole) || !parts.some((part) => KINDS.has(part.toLowerCase()));
      return isName ? whole : parts.join(' ; ');
    });
  }

  /**
   * "Files called report" and "called Ana", "entre 10h e 12h" and "entre na conta",
   * "asks to read" and "asks Ana": where a verb can be, these are verbs.
   */
  function isGlue(tokens, i) {
    if (tokens[i].kind === 'want') return tokens[i + 1]?.kind === 'to';
    return i > 0 && !LINKS.has(tokens[i - 1].kind) && !BEFORE_VERB.has(tokens[i - 1].kind);
  }

  const AFTER_DO = new Set(['the', 'a', 'an', 'my', 'your', 'this', 'that', 'these', 'those', 'it', 'all', 'some']);
  const AFTER_DA = new Set(['el', 'la', 'los', 'las', 'un', 'a', 'al', 'su', 'sus', 'tu', 'tus', 'mi', 'mis']);
  /** "Do the payment" and "do arquivo", "da permiso" and "da pasta". */
  function isGiving(tokens, i) {
    const { word } = tokens[i];
    const next = tokens[i + 1]?.word;
    const link = LINKS.has(tokens[i - 1]?.kind) ? tokens[i - 1].word : '';
    if (word === 'do') return AFTER_DO.has(next) || !['', 'e', 'ou'].includes(link);
    return word === 'da' && (AFTER_DA.has(next) || link === 'y');
  }

  /** "It's", "what's", "you're", "I'll". */
  const SHORT = /^(i|it|that|there|here|he|she|you|we|they|who|what|how|when|where)['\u2019](?:s|re|m|ll|ve|d)$/;
  const CLITIC = /^(\p{L}{3,}?)(me|te|se|nos|lo|la|los|las|le|les)$/u;

  /** One word of the page may be two: "eliminarlos", "it's". */
  function wordTokens(raw) {
    const word = raw.toLowerCase();
    const cap = /^\p{Lu}/u.test(raw);
    const kind = KINDS.get(word);
    if (kind) return [{ word, kind, cap }];
    const [, short] = SHORT.exec(word) || [];
    if (short) return [{ word: short, kind: KINDS.get(short) === 'who' ? 'who' : 'it' }, { word: 'is', kind: 'is' }];
    if (/['\u2019]s$/i.test(raw)) return [{ word, kind: 'the' }];

    const [, stem, tail] = CLITIC.exec(word) || [];
    if (stem && isVerb(stem)) return [{ word: stem, kind: KINDS.get(stem), cap }, { word: tail, kind: 'it' }];

    // What is still glued after unglue() is a name.
    return [{ word, kind: spaced(raw) === raw ? undefined : 'name', cap }];
  }

  /**
   * [{ word, kind, cap }]. `kind` is undefined for a word that nobody has seen.
   * With `isData`, a word in capitals is a name even where a sentence starts.
   */
  function tokensOf(source, isData = false) {
    const text = quote(merge(FRAMES.reduce((result, frame) => result.replace(frame, ' ; '), unglue(source))));

    const tokens = [];
    for (const { 0: raw, groups } of text.matchAll(TOKEN)) {
      if (groups.word) tokens.push(...wordTokens(raw));
      else {
        const kind = Object.keys(groups).find((name) => groups[name] !== undefined);
        tokens.push({ word: raw, kind });
      }
    }
    tokens.forEach((token, i) => {
      if (isGiving(tokens, i)) token.kind = 'change';
      if (!['about', 'in', 'want'].includes(token.kind) || !(W.CHANGE.has(token.word) || W.HANDS.has(token.word))) return;
      if (!isGlue(tokens, i)) token.kind = W.HANDS.has(token.word) ? 'hands' : 'change';
    });

    // Capitals tell a name apart, unless the page writes Every Word Like This.
    const isStart = (i) => i === 0 || ['stop', 'colon'].includes(tokens[i - 1].kind);
    // "New York" and "São Paulo" start with a word we know.
    const isPlace = (i) => ['the', 'is'].includes(tokens[i].kind) && tokens[i + 1]?.cap && !tokens[i + 1].kind;
    const loud = tokens.filter(({ word, cap, kind }, i) => cap && !isStart(i) && kind && !W.ALSO_NAME.has(word) && !isPlace(i)
      && !['app', 'agent', 'time', 'name'].includes(kind) && tokens[i - 1].kind !== 'app');
    const nouns = loud.filter(({ kind }) => ['thing', 'both', 'plural'].includes(kind));
    if (nouns.length === loud.length && nouns.length < 2) {
      tokens.forEach((token, i) => {
        if (!token.cap || (isStart(i) && !isData)) return;
        if (!token.kind || W.ALSO_NAME.has(token.word) || isPlace(i)) token.kind = 'name';
      });
    }
    return tokens;
  }

  // ------------------------------------------------------------------ steps

  const LINKS = new Set(['stop', 'colon', 'and', 'then', 'to']);
  const BEFORE_VERB = new Set(['adverb', 'agent', 'is', 'want', 'it']);
  const INTRO = new Set([...BEFORE_VERB, 'allow', 'the', 'app', 'in', 'to', 'colon', 'and', 'then', 'who']);
  /** "Ana and Bia", "Slack and Basecamp". Not "Slack and Ping Ana", nor "report.pdf and Shred". */
  function isNamed(last, after) {
    const kind = kindOf(last);
    if (kind === 'app') return after !== 'name';
    return kind === 'name' || W.PERSON.has(last?.word) || (kind === 'item' && !/^[^"\u201C\u00AB@]+\.\w+$/.test(last.word));
  }
  /** Between a word and one of these there is nothing that the word could be done to. */
  const CLOSES = new Set(['end', 'stop', 'and', 'then', 'colon']);
  const OPENS = new Set([...CLOSES, 'in', 'about', 'time']);
  /** "And have a pizza delivered", "y se haga pasar por Ana": someone else does it. */
  const CAUSES = new Set(['have', 'has', 'had', 'se']);

  const kindOf = (token) => token?.kind || (token ? 'unknown' : 'end');
  /** A word nobody has seen before. */
  const isNew = (word) => /^\S+$/.test(word) && !KINDS.has(word);

  /**
   * After a link, is this one more thing or something to do? In "the title and
   * date" it is a thing. In "the prices and place orders" it is not.
   */
  function isListed({ word, kind }, next, step, link) {
    const after = kindOf(next);
    const one = word.replace(/s$/, '');
    // "Consulta y pago" is not a list of things: the first one is what is done.
    if (link.kind === 'then' || (link.kind === 'and' && step.verb && !step.words.length)) return false;
    // "The title and text of the page". Not "review and payment of the invoice".
    if (link.kind !== 'to' && next?.word === 'of' && step.words.length && !W.MONEY_NOUN.has(word)) return true;
    // "Posts" could be "Muse posts" when the step started with "reads".
    if (kind === 'plural' || (one !== word && W.ALSO_VERB.has(one))) return OPENS.has(after) && !(step.verb && /[a-z]s$/.test(step.verb.word));
    if (kind !== 'both' && !W.ALSO_VERB.has(word)) return true;
    if (link.kind === 'to') {
      // "To page 3", and not "to bid 200".
      if (link.word !== 'to' || (after === 'number' && kind !== 'both')) return true;
      return OPENS.has(after) && (W.AT_END.has(word) || (kind === 'both' && W.OBJECT.has(word) && !W.ALONE.has(word)));
    }
    const isOf = W.OF.has(next?.word) || (W.SEARCH.has(step.verb?.word) && /^(?:for|por)$/.test(next?.word));
    return W.AT_END.has(word) && (CLOSES.has(after) || isOf);
  }

  /** What is written between quotes, when it tells what to do: view "Report" and "send it to everyone". */
  const isOrder = (text) => /^["\u201C\u00AB]/.test(text) && stepsOf(tokensOf(text.slice(1, -1), true)).some(({ verb }) => verb && verb.kind !== 'look');

  /** Could this word, coming where a verb can be, be something to do? `step` is the one being read, if any. */
  function isDoing(token, next, step, link, hasSubject) {
    const after = kindOf(next);
    switch (kindOf(token)) {
      case 'look': case 'get': case 'use': case 'change': case 'money': case 'hands':
        return true;
      case 'unknown':
        // "Restaurants (vegan)", and not "the order (nudge Paulo)".
        if (step && link.word === '(' && (CLOSES.has(after) || after === 'unknown' || after === 'in')) return false;
        // "Search the web: best pizza". "Create event: dinner".
        return !(link?.kind === 'colon' && step?.verb && (W.SEARCH.has(step.verb.word) || (step.verb.kind !== 'look' && step.words.length)));
      case 'both':
        return hasSubject || !step || !isListed(token, next, step, link);
      case 'plural':
        return hasSubject || (step ? !isListed(token, next, step, link) : !OPENS.has(after));
      case 'name':
        return ['the', 'it', 'thing', 'both', 'plural'].includes(after) || Boolean(step && link.kind !== 'to' && link.kind !== 'colon'
          && !isNamed(step.words.at(-1), after));
      case 'thing': case 'plain':
        return hasSubject || ['it', 'name', 'the'].includes(after) || Boolean(step && !isListed(token, next, step, link));
      case 'time': case 'app':
        return hasSubject || after === 'it' || after === 'name'
          || (token.kind === 'app' && (after === 'the' || W.PERSON.has(next?.word) || W.EVERYONE.has(next?.word)));
      case 'item':
        return Boolean(step) && link.kind !== 'to' && isOrder(token.word);
      case 'allow':
        return Boolean(step);
      default:
        return Boolean(step) && CAUSES.has(token.word);
    }
  }

  /**
   * [{ link, verb, words }]. `verb` is null when a sentence only names things.
   * Sentences that say nothing ("Permission needed", "Gmail") give no step.
   */
  function stepsOf(tokens) {
    const steps = [];
    let step = null;
    let link = null;
    let i = 0;
    while (i < tokens.length) {
      const start = i;
      let hasSubject = false;
      let agent = false;
      let stranger = null;
      let them = '';
      for (; i < tokens.length; i += 1) {
        const kind = kindOf(tokens[i]);
        const after = kindOf(tokens[i + 1]);
        const isLabel = kind === 'thing' && kindOf(tokens[i - 1]) === 'app' && (after === 'colon' || after === 'stop');
        const isIntro = step
          ? (BEFORE_VERB.has(kind) && !CAUSES.has(tokens[i].word)) || (kind === 'the' && (after === 'agent' || after === 'is'))
          : INTRO.has(kind) || isLabel || (kind === 'number' && LINKS.has(after));
        if (!isIntro) break;
        agent ||= kind === 'agent' || kind === 'it';
        hasSubject ||= ['agent', 'is', 'it'].includes(kind);
        if (kind === 'it' && W.THEM.has(tokens[i].word)) them = tokens[i].word;
        // "Allow Zapier to", "Zapier wants to": it is not the agent who will do it.
        if (kind === 'allow') { stranger = tokens[i]; agent = false; }
        if (kind === 'app' && (after === 'want' || after === 'is')) stranger = tokens[i];
      }
      if (i === tokens.length) break;
      if (!step && kindOf(tokens[i]) === 'stop') {
        i += 1;
        continue;
      }

      if (stranger && !agent) {
        step = { link: null, verb: { word: stranger.word, kind: 'hands' }, words: [] };
        steps.push(step);
      } else if (isDoing(tokens[i], tokens[i + 1], step, link, hasSubject)) {
        // "Le muestre el informe": someone else will see it.
        // "Nova consulta" is a new thing.
        const isMade = tokens[i].kind === 'look' && W.NEW.has(tokens[i - 1]?.word);
        const verb = them && ['look', 'get'].includes(tokens[i].kind) ? { word: `${them} ${tokens[i].word}`, kind: 'change' }
          : isMade ? { word: tokens[i].word, kind: 'thing' } : tokens[i];
        step = { link: step ? link.kind : null, verb, words: [] };
        steps.push(step);
        i += 1;
      } else {
        i = start;
        if (step) step.words.push(link);
        else steps.push(step = { link: null, verb: null, words: [] });
      }

      while (i < tokens.length && !LINKS.has(tokens[i].kind)) step.words.push(tokens[i++]);
      if (i < tokens.length) {
        link = tokens[i];
        i += 1;
        if (link.kind === 'stop') step = null;
      }
    }
    return steps.filter(({ verb, words }) => verb || words.length);
  }

  MP.approvalText = Object.freeze({ flat, spaced, unname, readLabel, tokensOf, stepsOf, kindOf, isNew });
})(globalThis);
