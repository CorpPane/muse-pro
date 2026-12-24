/*
 * Muse PRO: which approval cards may be answered without the person.
 *
 * The rule of the house is "when in doubt, leave it". The words are in
 * approval-words.js, approval-text.js cuts the text into steps, and
 * approval-preview.js looks for what the small print can hide.
 *
 *   Only reading       every step looks at something, and every word is known.
 *   Everyday changes   every step is a change we know, made to a thing we know.
 *
 * In both, a word nobody has seen before leaves the card for the person when it
 * could be something to do. Money, credentials, accounts, permissions and
 * deleting are looked for in the whole card, in any position, and win over
 * everything else.
 *
 * Input is plain text read from the card:
 *   { label, action, extra, details, button, agent }
 *   label:   what screen readers hear first, "Approval request for Gmail"
 *   action:  the title, which says what will be done
 *   extra:   anything else written on the card
 *   details: the preview (message body, search query, parameters)
 *   button:  label of the main button
 *   agent:   the name the person gave to their agent
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { bare, fold } = MP.base;
  const { flat, spaced, unname, readLabel, tokensOf, stepsOf, kindOf, isNew } = MP.approvalText;
  const { secretIn, commandIn, isQuery, linkIn, paramsOf, isKnownKey, keyOf } = MP.approvalPreview;
  const W = MP.approvalWords;

  /** Longer than this is not a request a person would read, so nobody answers it for them. */
  const LONGEST = { label: 300, action: 3000, extra: 3000, details: 12_000, button: 200 };
  const isTooLong = (card) => Object.entries(LONGEST).some(([key, longest]) => {
    const text = card[key] || '';
    // One character may stand for many: there are some that are a whole sentence.
    return text.length > longest || bare(text).length > longest;
  });

  const AMOUNT = new RegExp([
    '\\p{Sc}|\\br\\$|\\bs\\/ ?\\d',
    '\\b(?:usd|brl|eur|gbp|mxn|ars|cop|clp|pen|chf|cad|aud|jpy|inr)\\b|\\d ?(?:sol|k|mil) to\\b',
    '\\b(?:reais|dollars?|dolares|euros?|pesos|bucks|pounds|soles|yen|rupees|cents|centavos)\\b',
  ].join('|'), 'u');

  /** "Read the report and…": the page cut the text, and what is missing could be anything. */
  const isCut = (text) => /\.{3}[\s?!.)\]"\u201D]*$/.test(bare(text).slice(-30));

  /** A letter from an alphabet that none of our words use. */
  const OTHER_SCRIPT = /[^\p{Script=Latin}\P{L}]/u;

  // ------------------------------------------------------ the words of a step

  const NOUNS = new Set(['thing', 'both', 'plural', 'app', 'name', 'item', 'number', 'unknown']);
  const isNoun = (token) => NOUNS.has(kindOf(token));
  const firstWord = (words, test) => words.find(test)?.word || '';
  const has = (words, set) => firstWord(words, ({ word }) => set.has(word));
  const isPerson = (token) => kindOf(token) === 'name' || W.PERSON.has(token?.word) || (kindOf(token) === 'item' && token.word.includes('@'));
  const upTo = (words, ...kinds) => {
    const end = words.findIndex(({ kind }) => kinds.includes(kind));
    return end < 0 ? words : words.slice(0, end);
  };
  /** The first thing named from here on. */
  const thingIn = (words) => words.find(({ kind }) => !['the', 'plain', 'adverb'].includes(kind));

  /** "See who replied", "see what changed", "find the recipe you saved": someone already did it. */
  const isPast = (token, before) => token.kind === 'change' && (kindOf(before) === 'who'
    ? /^(?:who|quem|quien|quienes)$/.test(before.word) || /ed$/.test(token.word)
    : W.SAID.has(before?.word) && /(?:ed|sent|made|written|wrote)$/.test(token.word));

  /** "View sent messages", "read the email sent by Ana", "ver mensagens enviadas": says in which state they are. */
  function isState(token, i, words) {
    const next = kindOf(words[i + 1]);
    if (isPast(token, words[i - 1])) return true;
    if (/(?:ed|sent|written)$/.test(token.word) && ['change', 'hands'].includes(token.kind) && isNoun(words[i - 1])
      && (W.BY.has(words[i + 1]?.word) || (next === 'to' && W.YOU.has(words[i + 2]?.word)))) return true;
    // "Check if the store is closed".
    if (kindOf(words[i - 1]) === 'is' && (W.STATE.has(token.word) || /[ai]d[oa]s?$/.test(token.word)) && words.slice(0, i).some(({ kind }) => kind === 'who')) return true;
    if (W.STATE.has(token.word) && !isNoun(words[i - 1]) && ['thing', 'both', 'plural'].includes(next)) return true;
    return /[ai]d[oa]s?$/.test(token.word) && ['change', 'hands'].includes(token.kind) && isNoun(words[i - 1]) && !isNoun(words[i + 1])
      && !['to', 'the', 'it'].includes(next) && words.slice(0, i).every(({ kind }) => !['in', 'and', 'is', 'to', 'then', 'who'].includes(kind));
  }

  /**
   * Two things in a row, with nothing between them: "read the thread nuke the
   * list". The second article shows that the word before it is not a thing.
   * Returns that word, or ''.
   */
  function runsInto(words, i) {
    const [before, token, next] = [words[i - 1], words[i], words[i + 1]];
    const after = kindOf(next);
    if (token.kind === 'it') return before && !['in', 'near', 'about', 'to', 'plain', 'adverb', 'who', 'is', 'the'].includes(kindOf(before)) ? before.word : '';
    // "The events in Gmail this week" and "do Gmail o arquivo".
    const isAfterApp = kindOf(before) === 'app' && kindOf(words[i - 2]) === 'in';
    if (!isNoun(before) || isAfterApp || ['number', 'time'].includes(after)) return '';
    if (after === 'the' && ['number', 'time'].includes(kindOf(words[i + 2]))) return '';
    // In Spanish and in Portuguese, "a" may also be "to", and "new" comes after the thing.
    if (token.word === 'a' && ['name', 'thing', 'app', 'item'].includes(after)) return '';
    const isThing = ['thing', 'item'].includes(before.kind) && !W.ALSO_VERB.has(before.word);
    return isThing && (W.NEW.has(token.word) || (token.word === 'a' && after === 'the')) ? '' : before.word;
  }

  // ---------------------------------------------------------- only reading

  /**
   * Goes through what comes after a reading verb. Returns the word that does not
   * belong there, or ''. With `isLoose`, words nobody has seen are let through,
   * as long as nothing after them suggests that they are verbs.
   */
  function oddWord(verb, words, isLoose) {
    const isSearch = W.SEARCH.has(verb?.word);
    let isFree = isLoose || W.FINDS.has(verb?.word);
    let isClause = isLoose;
    for (let i = 0; i < words.length; i += 1) {
      const token = words[i];
      const before = words[i - 1];
      const next = words[i + 1];
      const [prev, after] = [kindOf(before), kindOf(next)];
      switch (kindOf(token)) {
        case 'unknown': {
          // After "for the" and the like comes a thing: "scan the inbox for newsletters".
          const isThing = (prev === 'in' || (['the', 'plain'].includes(prev) && kindOf(words[i - 2]) === 'in'))
            && !/(?:ing|ed|ndo|[ai]d[oa]s?)$/.test(token.word) && !['the', 'it', 'name'].includes(after);
          if (!isThing && (!isFree || (['and', 'then', 'to'].includes(prev) && before.word !== '('))) return token.word;
          break;
        }
        case 'about':
          // "See about the car" is to take care of it.
          if ((!next && !isLoose) || (!before && verb?.word === 'see')) return token.word;
          isFree = true;
          break;
        case 'colon':
          isFree ||= isSearch;
          break;
        case 'in':
          if (prev === 'in' || prev === 'the' || prev === 'to' || (!next && !isLoose)) return token.word;
          isFree ||= isSearch && /^(?:for|por)$/.test(token.word);
          break;
        case 'the':
          // "Read it and more".
          if (!next && prev === 'and' && (!isFree || i === 1 || W.NEW.has(token.word))) return token.word;
          if (runsInto(words, i)) return before.word;
          if (!isLoose && token.word === 'a' && isNoun(before) && ['name', 'thing', 'app', 'item', 'the'].includes(after)
            && !has(words.slice(0, i), W.WITH_TO)) return `a ${next.word}`;
          break;
        case 'it':
          // "Check me in", "check you in online". Showing, finding and getting are for someone.
          if (!before && (W.ME.has(token.word) || token.word === 'you') && !W.SHOW.has(verb?.word) && !isSearch && verb?.kind !== 'get') return token.word;
          if (runsInto(words, i) && !(next && isPast(next, token))) return before.word;
          break;
        case 'who':
          // "See who is free", "ver o que mudou". Not "check email if urgent reply to Ana".
          if (!isLoose && before && !['in', 'about', 'plain', 'adverb'].includes(prev) && !/^l?o$/.test(before.word)) return token.word;
          isClause = true;
          break;
        case 'is':
          if (!isClause) return token.word;
          break;
        case 'then':
          if (!['number', 'time'].includes(after) && !(after === 'the' && kindOf(words[i + 2]) === 'time') && !isLoose) return token.word;
          break;
        case 'to': {
          // A destination. "Flights to Lisbon" has one, and "the summary to Ana" sends it.
          const isPara = isSearch && /^para$|^pra$/.test(token.word);
          const isTrip = has(words.slice(0, i), W.WITH_TO) && (verb?.kind !== 'get' || (words[0].kind !== 'the' && has(words.slice(0, i), W.ROUTE)));
          const isKnown = isTrip || ['number', 'time'].includes(after) || isPara || W.ME.has(next?.word)
            || (i > 1 && isPast(before, words[i - 2])) || prev === 'use';
          if (!isLoose && (!isKnown || !next || /^(?:in|on)to$/.test(token.word))) return next ? `${token.word} ${next.word}` : token.word;
          break;
        }
        case 'away':
          if (!W.GOES.has(verb?.word)) return token.word;
          break;
        case 'both': case 'plural':
          // "See if the hotel will refund it".
          if (W.MODAL.has(before?.word)) return token.word;
          // "Read the calendar email Ana". And "read the open issues", where "open" is not a verb.
          if (isLoose) break;
          if (after === 'name') return token.word;
          if (W.STATE.has(token.word) && !isState(token, i, words)) return token.word;
          break;
        case 'change': case 'hands':
          if (!isState(token, i, words) && !(isLoose && token.kind === 'change')) return token.word;
          break;
        case 'money':
          if (!isState(token, i, words)) return token.word;
          break;
        case 'get': case 'allow': case 'want':
          return token.word;
        case 'use':
          // "Check who has access to the folder".
          if (!isLoose && !(isClause && prev === 'is')) return token.word;
          break;
        default:
      }
    }
    return '';
  }

  /** Reading verbs that take something, prove something or put something up for sale. */
  function isTaking(verb, words) {
    const object = upTo(words, 'in', 'to', 'about', 'colon', 'then', 'who');
    const things = object.filter((token) => ['thing', 'both', 'plural', 'time', 'name', 'item', 'look'].includes(token.kind));
    if (verb.kind === 'get') {
      const done = words.find(({ word }, i) => W.GOT.has(word) || (W.EVERYONE.has(word) && i === 0));
      if (done) return done.word;
      const [first] = object.filter(({ kind }) => kind !== 'it');
      const isRomance = /^(?:ob|extra[ei])/.test(verb.word);
      const isOne = W.ONE.has(first?.word) && !(isRomance && first.word === 'a');
      if (!first || isOne || W.NEW.has(first.word) || first.kind === 'number') return verb.word;
      // "Hotel prices" are prices. "Preços de hotéis" too, and there they come first.
      const main = isRomance ? things[0] : things.at(-1);
      if (!main || ['name', 'item'].includes(main.kind)) return verb.word;
      // "Get the meeting on the calendar" puts it there.
      const on = words.findIndex(({ word }) => word === 'on');
      if (on >= 0 && !main.word.endsWith('s') && !['time', 'app'].includes(kindOf(thingIn(words.slice(on + 1))))) return 'on';
      return [W.ORDERED, W.GOODS, W.DEVICE].some((set) => set.has(main.word)) ? main.word : '';
    }
    if (/^fetch/.test(verb.word) && has(object, W.GOODS)) return has(object, W.GOODS);
    if (W.LIST.has(verb.word)) {
      if (has(words, W.SHOP) || has(object, W.GOODS)) return has(words, W.SHOP) || has(object, W.GOODS);
      return things.some(({ word, kind }) => kind === 'item' || W.HOLDER.has(word) || word.endsWith('s')) ? '' : verb.word;
    }
    // Check "I agree", check yes, check the second option: it is a box.
    if (/^check/.test(verb.word) && (/^(?:["\u201C\u00AB]|yes$|no$)/.test(words[0]?.word) || object.some(({ word }) => /^(?:option|field|box)$/.test(word)))) return verb.word;
    return W.VERIFY.has(verb.word) ? has(words, W.POWER) : '';
  }

  /** Reading verbs that end up telling someone. */
  function isTelling(verb, words) {
    const [first, second] = words;
    if (W.SHOW.has(verb.word)) {
      const who = first?.word === 'a' ? second : first;
      if (isPerson(who) || W.THEM.has(who?.word) || W.EVERYONE.has(who?.word) || /^notifica/.test(who?.word)) return who.word;
      if (who === second && W.ALL.has(who?.word)) return who.word;
      // "Show the photo in the group", "show the comments to Ana".
      return firstWord(words, (token, i) => (token.kind === 'to' && !W.YOU.has(words[i + 1]?.word))
        || (token.kind === 'in' && !W.OF.has(token.word) && kindOf(thingIn(words.slice(i + 1))) !== 'time'));
    }
    // "Compare the prices in a new sheet", "summarize the meeting in the document": it is written there.
    const isOneTalk = W.SUM_UP.has(verb.word) && W.BETWEEN.has(thingIn(words)?.word) && !thingIn(words).word.endsWith('s');
    const at = W.SEARCH.has(verb.word) ? -1 : words.findIndex(({ word }, i) => {
      const next = thingIn(words.slice(i + 1));
      if (/^(?:for|para|pra)$/.test(word)) return W.SUM_UP.has(verb.word) && isPerson(next);
      const isWhere = /^(?:in|into|em|en|num|numa|no|na)$/.test(word) && W.OBJECT.has(next?.word) && next.kind !== 'time';
      return isWhere && (isOneTalk || /^num/.test(word) || W.ONE.has(words[i + 1]?.word));
    });
    if (at >= 0) return words[at].word;
    if (/^(?:review|revis)/.test(verb.word)) return has(upTo(words, 'in', 'to', 'about', 'colon'), W.RATED);
    return verb.word === 'search' && /^ads?$/.test(first?.word) ? first.word : '';
  }

  /** Reading verbs that end up asking someone: "check with Ana", "query the customer", "check the order by phone". */
  function isAsking(verb, words) {
    if (/^les?$/.test(words[0]?.word)) return words[0].word;
    const isSearch = W.SEARCH.has(verb.word) && !/^quer/.test(verb.word);
    // "Gather everyone", "find out the price from the seller", "look up the price by phone".
    if (!W.SHOW.has(verb.word) && W.EVERYONE.has(words[0]?.word)) return words[0].word;
    const from = words.findIndex(({ word }, i) => /^(?:from|through|with|com|con|do|da|del)$/.test(word) && isPerson(thingIn(words.slice(i + 1))));
    if (from >= 0 && (/^(?:findout|gather)/.test(verb.word) || (verb.kind === 'get' && (has(words, W.ASKED) || has(words, W.MONEY_NOUN))))) return thingIn(words.slice(from + 1)).word;
    const byPhone = words.find((token, i) => W.BY.has(token.word) && (/^(?:phone|telefone|telefono|sms|call)$/.test(thingIn(words.slice(i + 1))?.word)
      || (token.word === 'through' && isPerson(thingIn(words.slice(i + 1))))));
    if (byPhone) return byPhone.word;
    if (/^consult/.test(verb.word) && (has(words, W.MEMBER) || has(words, W.PERSON)) && words.some(({ kind }) => kind === 'about')) return verb.word;
    // "Buscar a Ana no aeroporto" is to pick her up.
    if (/^bus/.test(verb.word) && words[0]?.word === 'a' && kindOf(words[1]) === 'name') return `a ${words[1].word}`;
    if (isSearch && !W.WITH.has(words[0]?.word)) {
      // "Pesquisar o preco com o fornecedor". "Hoteis com piscina" is only what to look for.
      const at = words.findIndex(({ word }, i) => /^co[mn]$/.test(word) && kindOf(words[i + 1]) === 'the' && !W.ONE.has(words[i + 1].word)) + 2;
      return at > 1 && (isPerson(words[at]) || kindOf(words[at]) === 'unknown') ? words[at].word : '';
    }
    const who = words.indexOf(thingIn(words));
    if (isPerson(words[who]) && !W.SHOW.has(verb.word) && !W.LIST.has(verb.word) && !isNoun(words[who + 1])) return words[who].word;
    return firstWord(words, ({ word }, i) => (W.WITH.has(word) && !/^compar/.test(verb.word) && !has(words.slice(0, i), W.BETWEEN))
      || (W.BY.has(word) && W.CHANNEL.has(thingIn(words.slice(i + 1))?.word)));
  }

  /**
   * The first word that is not just reading, '' when it does not say what will
   * be read, or null when all of it is reading.
   */
  function notReading(steps, hasDetails) {
    if (!steps.length) return '';
    for (let i = 0; i < steps.length; i += 1) {
      const { verb, words } = steps[i];
      if (!verb) return words[0].word;
      if (verb.kind === 'use') {
        const then = steps[i + 1];
        if (then?.link !== 'to' || !['look', 'get'].includes(then.verb?.kind) || has(words, W.MONEY_NOUN) || has(words, W.POWER)) return verb.word;
      } else if (verb.kind !== 'look' && verb.kind !== 'get') return verb.word;
      const odd = isTaking(verb, words) || isTelling(verb, words) || isAsking(verb, words) || oddWord(verb, words, false);
      if (odd) return odd;
    }
    // "Check", "read it": what?
    const isEnough = ({ word }) => W.GOES.has(word) || (W.SEARCH.has(word) && !/^look/.test(word));
    const isNamed = ({ verb, words }) => isEnough(verb) || words.some((token) => isNoun(token) || ['time', 'look', 'who'].includes(token.kind));
    return hasDetails || steps.some(isNamed) ? null : '';
  }

  /** "Will be deleted", "serão automaticamente apagados". */
  function passiveIn(tokens) {
    return firstWord(tokens, ({ kind }, i) => {
      if (kind !== 'change' && kind !== 'money' && kind !== 'hands') return false;
      let at = i - 1;
      while (tokens[at]?.kind === 'adverb') at -= 1;
      return ['is', 'get'].includes(tokens[at]?.kind);
    });
  }

  const unquote = (text) => text.replace(/["\u201C\u201D\u00AB\u00BB]/g, ' ');
  const DOING = ['both', 'plural', 'change', 'money', 'hands'];

  /** The words of a search are free, unless they are written as an order. */
  function orderIn(text) {
    const tokens = tokensOf(flat(text), true);
    return stepsOf(tokens).find(({ verb }) => DOING.includes(verb?.kind))?.verb.word || passiveIn(tokens) || null;
  }

  /** "Method: POST", {"action": "delete"}. */
  const FIELD = /\b(?:action|operation|method|command|acao|accion|operacao|operacion|metodo|comando)["']? ?[:=] ?["']?(\p{L}+)/gu;
  const ACTION_KEY = new Set(['action', 'operation', 'method', 'op']);
  const isLookWord = (word) => W.LOOK.has(word) || /^(?:get|head|options)$/.test(word);

  /** The same as notReading, for the parameters of a tool. */
  function notReadingParams(params) {
    const isOne = params.some(({ key }) => /(?:^|[_-])id$|[a-z]Id$/.test(key));
    for (const { key, text } of params) {
      if (!isKnownKey(key, W.READ_KEY)) return key;
      // The state of a list is what to look for. The state of one thing is what it will become.
      if (isOne && text && /^(?:state|status)$/.test(keyOf(key))) return text;
      let odd = null;
      if (W.QUERY_KEY.has(keyOf(key))) odd = orderIn(text);
      else if (ACTION_KEY.has(keyOf(key))) odd = !text || isLookWord(fold(text)) ? null : text;
      else {
        const tokens = tokensOf(flat(unquote(text)), true);
        odd = firstWord(tokens, ({ kind }) => kind === 'hands' || kind === 'money') || (/\s/.test(text.trim()) ? orderIn(text) : null) || null;
      }
      if (odd !== null) return odd;
    }
    return null;
  }

  /** The same as notReading, for the preview of a reading request. */
  function notReadingBody(details, isSearch) {
    if (!details || isQuery(details)) return null;
    const params = paramsOf(details);
    if (params) return notReadingParams(params);
    const action = [...fold(details).matchAll(FIELD)].map((match) => match[1]).find((word) => !isLookWord(word));
    if (action) return action;
    if (isSearch) return orderIn(details);
    if (OTHER_SCRIPT.test(details)) return '';
    for (const { verb, words } of stepsOf(tokensOf(flat(unquote(details)), true))) {
      if (verb && verb.kind !== 'look') return verb.word;
      const odd = (verb && isAsking(verb, words)) || oddWord(verb, words, false);
      if (odd) return odd;
    }
    return null;
  }

  // ------------------------------------------------------- everyday changes

  const CHANGES = new Set(['change', 'both', 'plural']);
  const QUIET = new Set(['the', 'plain', 'adverb', 'near', 'time', 'and', 'agent', 'want', 'is', 'away']);
  /** What these may be done to. With anything else, the person decides. */
  const ONLY = [
    [W.YES, W.SMALL], [W.BOOK, W.BOOKED], [W.SHARE, W.CONTENT], [W.GIVE, W.CONTENT], [W.FIX, W.TEXTUAL],
    [W.CLOSE, W.CLOSABLE], [W.HALT, W.PLAYED],
  ];

  /** What a change is made to: up to the word that says where, to whom or about what. */
  function objectOf(verb, words) {
    // "Click on the button" is about the button, and in "mark it as read" the last words are how.
    const isOn = (W.PRESS.has(verb.word) || W.SELECT.has(verb.word)) && words[0]?.kind === 'in';
    // "Change the name of the document" is about the document.
    const of = words.findIndex(({ kind }) => kind !== 'the');
    const isPart = W.PART.has(words[of]?.word) && W.OF.has(words[of + 1]?.word);
    const object = upTo(isOn ? words.slice(1) : isPart ? words.slice(of + 2) : words, 'in', 'to', 'about', 'colon', 'then', 'who');
    const how = object.findIndex(({ word }, i) => word === 'como' || (word === 'as' && (i > 0 || /^mark/.test(verb.word))));
    return how < 0 ? object : object.slice(0, how);
  }

  /**
   * "Email Ana the report": who it is for, and the other words. In "tell Ana I am
   * late" there are no other words: that is what will be said to her.
   */
  function splitPerson(verb, words) {
    if (![W.PEOPLE, W.SEND, W.ADD].some((set) => set.has(verb.word))) return { hasPerson: false, rest: words };
    let at = 0;
    let hasPerson = false;
    const isPart = (token) => isPerson(token) || ['the', 'and'].includes(token.kind) || (token.kind === 'to' && !hasPerson);
    while (at < words.length && isPart(words[at]) && !W.SAID.has(words[at].word) && !(hasPerson && words[at].word === 'a')) {
      hasPerson ||= isPerson(words[at]);
      at += 1;
    }
    if (!hasPerson) return { hasPerson, rest: words };
    const rest = words.slice(at);
    const [first, second] = rest;
    const isSaid = W.PEOPLE.has(verb.word) && (['who', 'about', 'colon'].includes(first?.kind) || W.SAID.has(first?.word) || second?.word === 'que');
    return { hasPerson, rest: isSaid ? [] : rest };
  }

  /** "Open the folder for Dora", "abrir a pasta para todo mundo": someone else will see it. */
  const isForSomeone = (words) => words.some((token, i) => {
    if (!/^(?:to|for|para|pra|a)$/.test(token.word)) return false;
    const who = thingIn(words.slice(i + 1));
    return isPerson(who) || W.ALL.has(words[i + 1]?.word) || (token.word !== 'a' && kindOf(who) === 'unknown');
  });

  /** Files that do something when they are opened. */
  const RUNS = /\.(?:app|exe|msi|dmg|pkg|deb|rpm|sh|bat|cmd|ps1|scr|jar|apk|zip|command)["\u201D]?$|\/s?bin\//i;

  /** Verbs that say little, and things that cannot be given or sent like a letter. Returns the word, or ''. */
  function oddPair(verb, words, nouns) {
    const { word } = verb;
    const to = words.findIndex(({ kind }) => kind === 'to');
    // "The link to the folder" is the folder.
    const whole = /^links?$/.test(nouns.at(-1)?.word) && to >= 0 ? [...nouns, thingIn(words.slice(to + 1))] : nouns;
    const space = whole.find((token) => W.SPACE.has(token?.word))?.word;
    if (space && [W.SEND, W.GIVE, W.SHARE].some((set) => set.has(word))) return space;
    if (W.MOVE.has(word) && to >= 0 && isPerson(thingIn(words.slice(to + 1)))) return thingIn(words.slice(to + 1)).word;
    if (W.ADD.has(word) && has(nouns, W.MEMBER) && has(words, W.SPACE)) return has(words, W.SPACE);
    if (W.SEND.has(word) && has(nouns, W.FORM)) return has(nouns, W.FORM);
    if (W.FOLLOW.has(word) && nouns.some((token) => W.PRESSED.has(token.word))) return word;
    if (W.DO.has(word) && nouns.every((token) => /^(?:tasks?|tarefas?|tareas?)$/.test(token.word))) return word;
    if (W.OPEN.has(word) && (isForSomeone(words) || nouns.some((token) => RUNS.test(token.word)))) return word;
    // "Create a share link".
    return nouns.find((token) => /^(?:shar|compart)/.test(token.word))?.word || '';
  }

  /**
   * What is not clear about a change: the verb alone, or what it is done to.
   * `before` is what the last step was about, for "find the folder and share it".
   * Returns '' when it is clear.
   */
  function unclear(verb, words, { hasPerson, rest }, before, isButton) {
    const { word } = verb;
    if (![W.CHANGE, W.BOTH, W.PLURAL].some((set) => set.has(word)) || W.STARTS.has(word)) return word;
    if (has(words, W.EMPTY)) return has(words, W.EMPTY);
    // "Go to the page". Not "go for it", nor "go with the cheapest".
    if (/^go/.test(word) && words.length && words[0].kind !== 'to' && !W.TURN.has(words[0].word)) return word;
    if (W.INVITE.has(word) || (W.ADD.has(word) && hasPerson)) {
      const where = rest.filter((token) => isNoun(token) && token.kind !== 'number');
      return hasPerson && where.length && where.every((token) => W.GATHERING.has(token.word)) ? '' : word;
    }
    const object = objectOf(verb, rest);
    const core = object.filter((token, i) => !QUIET.has(kindOf(token)) && !isState(token, i, object));
    const [first] = core;
    let nouns = core.filter(({ kind }) => kind !== 'number');
    const isKnown = (token) => W.OBJECT.has(token.word) || token.kind === 'item';
    // "Find the folder and share it", or a button that says "Send".
    const isBefore = (first?.kind === 'it' || (isButton && !words.length)) && before.some(isKnown);
    if (isBefore) nouns = before;
    if (!nouns.length) {
      if (first) return first.word;
      if (hasPerson && W.PEOPLE.has(word)) return '';
      if (W.REMIND.has(word) && words.some(({ kind }) => kind === 'item')) return '';
      // "Publish to Instagram", and not "publish to the web".
      if (W.ALONE.has(word) && words.length) return words.some((token) => W.ONLINE.has(token.word)) ? word : '';
      const isMark = /^mar[ck]/.test(word) && words.length;
      return W.REPLY.has(word) || isMark ? '' : word;
    }
    if (first?.kind === 'it' && !isBefore) return W.ME.has(first.word) && W.PEOPLE.has(word) ? '' : word;
    const strange = nouns.find((token) => !['thing', 'both', 'plural', 'app', 'name', 'item', 'look'].includes(kindOf(token)));
    if (strange) return strange.word;
    if (!nouns.some(isKnown)) return nouns.at(-1).word;
    const odd = oddPair(verb, words, nouns);
    if (odd) return odd;
    const [, allowed] = ONLY.find(([set]) => set.has(word)) || [];
    if (allowed) return nouns.find((token, i) => !allowed.has(token.word) && token.kind !== 'app' && !(i && token.kind === 'item'))?.word || '';
    if (W.MODIFY.has(word)) {
      const many = nouns.find((token) => token.kind === 'plural' || (token.kind === 'thing' && token.word.endsWith('s') && token.word !== 'status'));
      if (many) return many.word;
      if (nouns.every((token) => /^(?:e?mail|correo)$/.test(token.word))) return first.word;
    }
    return '';
  }

  /** After "for", "of" and "with" comes the subject: "a list of ideas for the party". */
  function isSubject(verb, words, i) {
    const link = words.slice(0, i).findLast(({ kind }) => kind === 'in' || kind === 'to');
    const isFor = /^(?:for|por)$/.test(link?.word) || (/^pa?ra$/.test(link?.word) && W.CREATE.has(verb.word));
    return Boolean(link) && (isFor || W.OF.has(link.word) || W.WITH.has(link.word)) && !['the', 'it', 'name'].includes(kindOf(words[i + 1]));
  }

  /**
   * What goes with a change: to whom, where, when. Returns the word that does not
   * belong there, or ''. After "about" or "tell Ana that" comes what will be said.
   */
  function oddDetail(verb, words) {
    for (let i = 0; i < words.length; i += 1) {
      const token = words[i];
      const [prev, after] = [kindOf(words[i - 1]), kindOf(words[i + 1])];
      const kind = kindOf(token);
      if (kind === 'about' || kind === 'colon') return '';
      if (W.ALL.has(token.word) && after !== 'time' && !(after === 'the' && kindOf(words[i + 2]) === 'time')) return token.word;
      if (token.word === 'as' || token.word === 'como') continue;
      switch (kind) {
        case 'unknown':
          // "To the shopping list".
          if (!isSubject(verb, words, i) && !(['the', 'plain'].includes(prev) && W.OBJECT.has(words[i + 1]?.word))) return token.word;
          break;
        case 'the': case 'it': {
          const before = runsInto(words, i);
          if (before) return before;
          break;
        }
        case 'both': case 'plural':
          if (after === 'name' && isNoun(words[i - 1])) return token.word;
          break;
        case 'change':
          if (!isState(token, i, words)) return token.word;
          break;
        case 'in': case 'to':
          if (after === 'end') return token.word;
          break;
        case 'then':
          if (!['number', 'time'].includes(after) && !(after === 'the' && kindOf(words[i + 2]) === 'time')) return token.word;
          break;
        case 'away':
          if (!W.GOES.has(verb.word)) return token.word;
          break;
        case 'is': case 'who': case 'use': case 'get': case 'allow': case 'want': case 'money': case 'hands':
          return token.word;
        default:
          if (prev === 'end' && kind === 'and') return token.word;
      }
    }
    return '';
  }

  /** The first word that is not understood, '' when nothing is said, or null when all of it is. */
  function notUnderstood(steps) {
    if (!steps.length) return '';
    let before = [];
    for (let i = 0; i < steps.length; i += 1) {
      const { verb, words, isButton } = steps[i];
      if (!verb) return words[0].word;
      let odd = '';
      if (verb.kind === 'look') {
        // "Show the calendar to the team" lets them see it. "Fetch a ride" is to call one.
        const isShowing = W.SHOW.has(verb.word) && !has(objectOf(verb, words), W.CONTENT);
        odd = isTaking(verb, words) || (isShowing && isTelling(verb, words)) || oddWord(verb, words, !/^fetch/.test(verb.word));
      } else if (verb.kind === 'get') odd = isTaking(verb, words) || oddWord(verb, words, false);
      else if (verb.kind === 'use') {
        // "Use Gmail": to do what?
        if (steps[i + 1]?.link !== 'to' || !steps[i + 1].verb) return verb.word;
        odd = words.find((token) => ['unknown', 'name'].includes(kindOf(token)))?.word || oddWord(verb, words, true);
      } else if (CHANGES.has(verb.kind)) {
        const split = splitPerson(verb, words);
        odd = unclear(verb, words, split, before, isButton) || oddDetail(verb, split.rest);
      } else return verb.word;
      if (odd) return odd;
      const object = objectOf(verb, words).filter((token) => isNoun(token) && token.kind !== 'number');
      if (object.length) before = object;
      else if (!isButton) before = words.filter((token) => W.OBJECT.has(token.word) || token.kind === 'item').concat(before.length && words.some(({ kind }) => kind === 'it') ? before : []);
    }
    return null;
  }

  // ------------------------------------------------------------- the card

  const ONCE = '(?: (?:once|this time|action|request|uma vez|esta vez|agora|acao|solicitacao|una vez|ahora|accion|solicitud))?$';
  /** Labels that only let the agent go on. */
  const LET = new RegExp(`^(?:allow|approve|yes|permitir|aprovar|sim|aprobar|si)${ONCE}`);
  /** These also accept what is written on the card. */
  const GO_ON = new RegExp(`^(?:accept|confirm|continue|ok(?:ay)?|proceed|done|aceitar|confirmar|continuar|prosseguir|aceptar)${ONCE}`);
  const LETS = /^(?:allow|approve|permitir|aprovar|aprobar|authorize|autorizar)\b/;
  /** "Always allow", "Allow all". */
  const FOREVER = /\b(?:always|all|everything|sempre|tudo|siempre|tod[oa]s?)\b/;

  /** Is this step only sending something that was written? */
  function isLetter({ verb, words }) {
    if (!verb || !W.SEND.has(verb.word)) return false;
    const nouns = objectOf(verb, words)
      .filter((token) => ['thing', 'both', 'plural', 'item', 'unknown'].includes(kindOf(token)) && !W.PERSON.has(token.word));
    return nouns.length ? nouns.every(({ word }) => W.LETTER.has(word)) : [W.REPLY, W.ALONE, W.PEOPLE].some((set) => set.has(verb.word));
  }

  /**
   * What a message or a note is about. "An email about the invoice" and "a note
   * about the contract" change neither. In a note, only things: "a document to
   * sell the car" may be more than a document.
   */
  function subjectOf(step) {
    const { verb, words } = step;
    const isMail = isLetter(step);
    const nouns = verb ? objectOf(verb, words).filter(isNoun) : [];
    const isNote = !isMail && W.CREATE.has(verb?.word) && nouns.length > 0 && nouns.every(({ word }) => W.NOTEPAD.has(word));
    if (!isMail && !isNote) return [];
    const isLink = ({ word, kind }) => kind === 'about' || kind === 'colon'
      || (isNote && (W.OF.has(word) || W.WITH.has(word) || /^(?:for|por|para)$/.test(word)));
    const start = words.findIndex(isLink);
    return start < 0 ? [] : words.slice(start + 1).filter(({ kind }) => isMail || !['money', 'hands', 'change'].includes(kind));
  }

  const QUOTES = /["\u201C\u00AB]([^"\u201C\u201D\u00AB\u00BB]+)["\u201D\u00BB]/g;
  const LABEL_KINDS = new Set(['the', 'plain', 'adverb', 'in', 'and', 'thing', 'time', 'look', 'app', 'number', 'colon', 'stop', 'item']);

  /** Whatever is written on a button is what pressing it does. Returns the word that is not clear, or null. */
  function notALabel(labels) {
    for (const label of labels) {
      const tokens = tokensOf(flat(label), true);
      const power = firstWord(tokens, ({ word }) => W.MONEY_NOUN.has(word) || W.POWER.has(word));
      if (power) return power;
      const odd = firstWord(tokens, (token) => !LABEL_KINDS.has(kindOf(token)));
      const steps = stepsOf(tokens);
      if (odd && (!steps.length || notUnderstood(steps) !== null)) return odd;
    }
    return null;
  }

  /** "Click the button": which one? Returns the word that is not clear, or null. */
  function notPressable(steps, action, details) {
    const presses = steps.filter(({ verb }) => W.PRESS.has(verb?.word) || W.SELECT.has(verb?.word));
    if (!presses.length) return null;
    // {"element": "Submit", "ref": "e42"}: the label is in one of the parameters.
    const params = paramsOf(details);
    const shown = params ? params.filter(({ key, text }) => text && !/^(?:ref|id|x|y|index)$|[a-z_-]id$/i.test(key)).map(({ text }) => text) : [details];
    const written = [...Array.from(action.matchAll(QUOTES), (match) => match[1]), ...shown].filter(Boolean);
    for (const { verb, words } of presses) {
      // "The second button" says as little as "the button".
      const name = objectOf(verb, words).filter(({ word, kind }) => W.TURN.has(word)
        || (!W.PRESSED.has(word) && !['the', 'item', 'plain', 'adverb'].includes(kind) && word !== 'segunda'));
      if (name.length && W.PRESS.has(verb.word)) written.push(name.map(({ word }) => word).join(' '));
      else if (!name.length && !written.length) return verb.word;
    }
    return notALabel(written);
  }

  /**
   * "Open the document" only shows it. "Open a document" may create one, and
   * to open an account or a door is something else.
   */
  function asLook(step) {
    const { verb, words } = step;
    const [first] = words;
    if (!W.OPEN.has(verb?.word) || first?.kind !== 'the' || W.NEW.has(first.word) || isForSomeone(words)) return step;
    // In Portuguese, "a" is "the".
    if (W.ONE.has(first.word) && !(first.word === 'a' && /^(?:ab|visita)/.test(verb.word))) return step;
    // "Open the pricing page": whatever that word is, it is a page.
    const isWhich = (token, next) => token.kind === 'name' || token.kind === 'item' || (kindOf(token) === 'unknown' && W.READABLE.has(next?.word));
    const nouns = objectOf(verb, words).filter((token, i, all) => isNoun(token) && !isWhich(token, all[i + 1]));
    return nouns.length && nouns.every(({ word }) => W.READABLE.has(word)) ? { ...step, verb: { ...verb, kind: 'look' } } : step;
  }

  /** The first change that the steps name, in any position. */
  function changeIn(steps) {
    const isChange = (token, i, words) => ['change', 'money', 'hands'].includes(token.kind) && !isState(token, i, words);
    return steps.map(({ verb, words }) => (
      verb && !['look', 'get', 'use', 'unknown'].includes(kindOf(verb)) ? verb.word : firstWord(words, isChange)
    )).find(Boolean) || '';
  }

  /** Accounts, permissions, and what cannot be taken back. `verbs` are the ones that start a step. */
  const powerIn = (tokens, names, verbs) => firstWord(tokens, ({ kind }) => kind === 'hands')
    || firstWord(names, (token) => W.POWER.has(token.word) || (token.kind === 'use' && !verbs.includes(token)));

  /** Things that cost, and trips. The verbs of money are seen before. */
  function moneyIn(names, steps) {
    const trip = steps.find(({ verb, words }) => /^(?:book|reserv)/.test(verb?.word) && has(words, W.ORDERED));
    return (trip ? has(trip.words, W.ORDERED) : '')
      || firstWord(names, ({ word, kind }) => kind !== 'name' && W.MONEY_NOUN.has(word));
  }

  /** The words of the preview that say what will be done. In a message, what is written to someone is not. */
  function bodyOf(details, params, isMessage) {
    if (!params) return isMessage ? '' : unquote(details);
    return params.filter(({ key }) => !(isMessage && W.WRITE_KEY.has(keyOf(key)))).map(({ key, text }) => `${key} : ${unquote(text)}`).join('\n');
  }

  /**
   * @returns {{kind: 'read'|'look'|'act'|'money'|'danger'|'unknown', hit: string, acts: string}}
   *   look: it only looks at things, but has a word we do not know
   *   hit:  the text that decided it, shown to the person
   *   acts: the first change named on the card, if any
   */
  function classify(card) {
    const { label = '', action = '', extra = '', details = '', button = '', agent = '' } = card;
    if (isTooLong(card) || [label, action, button].some(isCut)) return { kind: 'unknown', hit: '', acts: '' };

    const { service, rest } = readLabel(label);
    const yes = fold(button);
    const isLet = !yes || LET.test(yes);
    const isGoOn = GO_ON.test(yes);
    const title = tokensOf([rest, unname(action, agent)].filter(Boolean).join(' | '));
    const beside = tokensOf(flat(extra));
    const named = tokensOf(flat(service));
    const pressed = isLet || isGoOn ? [] : tokensOf(flat(button));
    // "Approval request for deleting the thread": here the service is what will be done.
    const asked = stepsOf(named).filter(({ verb, words }) => DOING.includes(verb?.kind)
      && (words.length || verb.kind === 'money' || verb.kind === 'hands' || W.MONEY_NOUN.has(verb.word)));
    const steps = [...asked, ...stepsOf(title), ...stepsOf(beside)].map(asLook);
    const buttonSteps = stepsOf(pressed).map((step) => ({ ...step, isButton: true }));
    const verbs = steps.map(({ verb }) => verb).filter(Boolean);
    const changes = steps.filter(({ verb }) => CHANGES.has(verb?.kind));
    // With "reply to Rita and open the page", the preview may be about the page.
    const isMessage = changes.length > 0 && changes.every(isLetter) && !verbs.some(({ word }) => W.OPEN.has(word));
    const isSearch = steps.some(({ verb, words }) => W.SEARCH.has(verb?.word) && verb.word !== 'query' && (!/^looks?$|^looking$/.test(verb.word) || words[0]?.word === 'for'));
    const isForeign = OTHER_SCRIPT.test(`${action} ${extra} ${button}`);

    let acts = changeIn([...steps, ...buttonSteps]) || (isGoOn ? yes : '');
    const answer = (kind, hit) => ({ kind, hit, acts });

    const text = [label, action, extra, button].join(' ; ');
    const secret = secretIn(text, details, isMessage);
    if (secret) return answer('danger', secret);
    // What a message says is not run or opened by anyone.
    const small = isMessage ? text : `${text}\n${details}`;
    const hidden = commandIn(small) || linkIn(small);
    if (hidden) return answer('danger', hidden);

    let odd = '';
    if (isLet && !acts && !isForeign) {
      odd = notReading(steps, details !== '') ?? notReadingBody(details, isSearch);
      if (odd === null) return answer('read', verbs[0].word);
      // "Show it to Ana": every word is known, and it is not only reading.
      if (odd && !isNew(odd)) acts = odd;
    }

    // From here on it is a change, or something that is not clear. When it only
    // has a strange word, the names of things say nothing about what is done.
    const isLook = Boolean(verbs.length && isLet && !acts) && verbs.every(({ kind }) => kind === 'look' || kind === 'get');
    const params = paramsOf(details);
    const body = tokensOf(flat(bodyOf(details, params, isMessage)), true);
    const told = new Set(steps.flatMap(subjectOf));
    const said = [...title, ...beside, ...pressed, ...body].filter((token) => !told.has(token));
    const names = isLook ? (isSearch ? [] : body) : [...said, ...named.filter(({ word }) => !W.CHANNEL.has(word))];
    // "Always allow", "Allow automatically": more than this request.
    if (FOREVER.test(yes) || (!isLet && LETS.test(yes))) return answer('danger', yes);
    // Before the names: "conta" is an account, but in "pagar a conta" what matters is the verb.
    const pays = firstWord(said, ({ kind }) => kind === 'money');
    const power = pays ? '' : powerIn(said, names, verbs);
    if (power) return answer('danger', power);
    const amount = isLook ? '' : fold(isMessage ? text : `${text} ; ${details}`).match(AMOUNT)?.[0];
    const money = pays || moneyIn(names, steps) || amount;
    if (money) return answer('money', money);

    if (isForeign || (!isMessage && !isSearch && OTHER_SCRIPT.test(details))) return answer('unknown', '');
    if (isGoOn && !changes.length) return answer('unknown', yes);
    // "Read the log", and under it something that nobody asked to read.
    const order = isLook && !isSearch && stepsOf(body).find(({ verb }) => verb && !['look', 'get'].includes(verb.kind))?.verb.word;
    if (order) return answer('unknown', order);
    const strangeKey = params?.find(({ key }) => !isKnownKey(key, W.READ_KEY, W.WRITE_KEY))?.key;
    const strange = strangeKey ?? notUnderstood([...steps, ...buttonSteps]) ?? notPressable(steps, action, details);
    if (strange !== null) return answer('unknown', strange);
    return acts ? answer('act', acts) : answer('look', odd);
  }

  // ---------------------------------------------------------------- decision

  /** Words in one form, to compare with the ones the person wrote. */
  const plainWords = (text) => ` ${fold(spaced(String(text ?? ''))).replace(/\be-?mail/g, 'email').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

  /** The person's own "never approve" words, matched from the start of a word. */
  function neverWord(card, never) {
    const { service, rest } = readLabel(card.label);
    const text = [service || rest, card.action, card.extra, card.details, card.button].map(plainWords).join('');
    return (never || []).find((word) => {
      const wanted = plainWords(word).trimEnd();
      return wanted && text.includes(wanted);
    }) || '';
  }

  /** Is auto-approve on right now? It can be switched on for a limited time. */
  function isActive(settings, now) {
    return Boolean(settings.enabled) && (!settings.until || now < settings.until);
  }

  /**
   * @returns {{approve: boolean, reason: string, hit: string, kind: string}}
   *   reason: 'ok' | 'off' | 'word' | 'money' | 'danger' | 'acts' | 'strange' | 'unknown'
   */
  function decide(card, settings, now) {
    if (!isActive(settings, now)) return { approve: false, reason: 'off', hit: '', kind: '' };
    if (isTooLong(card)) return { approve: false, reason: 'unknown', hit: '', kind: 'unknown' };
    const word = neverWord(card, settings.never);
    if (word) return { approve: false, reason: 'word', hit: word, kind: '' };
    const { kind, hit, acts } = classify(card);
    const isAll = settings.mode === 'all';
    if (kind === 'read' || (isAll && (kind === 'look' || kind === 'act'))) return { approve: true, reason: 'ok', hit, kind };
    if (kind === 'money' || kind === 'danger') return { approve: false, reason: kind, hit, kind };
    if (!isAll && acts) return { approve: false, reason: 'acts', hit: acts, kind };
    return { approve: false, reason: hit && isNew(hit) ? 'strange' : 'unknown', hit, kind };
  }

  /** Same text means same card. Anything else has to be judged again. */
  function signature(card) {
    return [card.label, card.action, card.extra, card.details, card.button].map((part) => fold(part)).join('\u0001');
  }

  /** At most `max` approvals in a minute, so a loop cannot run away. */
  function overLimit(times, now, max = 20) {
    return times.filter((time) => now - time < 60_000).length >= max;
  }

  MP.approvals = Object.freeze({ classify, decide, isActive, neverWord, signature, overLimit });
})(globalThis);
