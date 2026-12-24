// Draws the images of the README and of the store. They come from the real
// extension, running on the stand-in site. Every name in them is invented.
//
//   npm run images            README images, in docs/images
//   npm run images -- store   store images in three languages, in dist/store
//   npm run images -- store es   only the ones in Spanish
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from '../tests/e2e/harness.mjs';
import { chatKey, sampleQuota, sampleState } from '../tests/e2e/sample.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const [forStore, onlyLanguage] = process.argv.slice(2);

const WORDS = {
  en: {
    lang: 'en-US',
    labels: { search: 'Search', chats: 'Chats', channels: 'Channels', ask: 'Message', service: 'Approval request for', request: 'Allow {agent} to {ask}?' },
    main: 'Main chat',
    folders: ['Work', 'Clients', 'Study'],
    rules: ['invoice', 'acme'],
    channels: ['Family group', 'Work group'],
    chats: [['Launch plan for the spring', '2m'], ['Invoice template for Acme', '18m'], ['Trip to Lisbon', '1h'], ['Weekly report', '3h'], ['Contract review with Acme', '5h'],
      ['Physics exam notes', 'Yesterday'], ['Homepage copy', 'Yesterday'], ['Bug in the checkout page', 'Tue'], ['Birthday gift ideas', 'Mon'], ['Study group schedule', 'Mon']],
    question: 'Which launch date is safer?',
    answer: ['The second week of March.', 'Suppliers confirm by February 20', 'No holiday in the period', 'Two weeks left for the photos'],
    reads: ["read today's calendar", 'search the web for hotels in Lisbon'],
    card: ['pay the electricity bill', 'City Power, $84.20, due tomorrow', 'Deny', 'Allow once'],
    snippets: [['summary', 'Summarize this in 5 points, most important first.'], ['reply', 'Write a short, friendly reply to {{name}} about {{subject}}.'], ['plan', 'Today is {{weekday}}. Plan my day around: {{cursor}}']],
    titles: [
      ['Folders in the Muse AI sidebar', 'Drag chats into colored folders, or let a word in the title file them for you.'],
      ['Approves reading. Leaves money to you', 'Payments, purchases, passwords and account changes always wait for your decision.'],
      ['Will the week last?', 'Your weekly usage, the pace you are going at and the day it would run out.'],
      ['Your prompts, one slash away', 'Type / and the name, or press a key. Blanks like {{name}} are asked before inserting.'],
      ['100% free and open source', 'MIT license. No account, no ads, no tracking. The code is on GitHub for anyone to read.'],
    ],
    tile: 'Folders for Muse AI. Free and open source.',
  },
  'pt-BR': {
    lang: 'pt-BR',
    labels: { search: 'Pesquisar', chats: 'Conversas', channels: 'Canais', ask: 'Mensagem', service: 'Pedido de aprovação para', request: '{agent} quer {ask}.' },
    main: 'Conversa principal',
    folders: ['Trabalho', 'Clientes', 'Estudos'],
    rules: ['fatura', 'acme'],
    channels: ['Grupo da família', 'Grupo do trabalho'],
    chats: [['Plano de lançamento', '2 min'], ['Modelo de fatura da Acme', '18 min'], ['Viagem para Lisboa', '1 h'], ['Relatório semanal', '3 h'], ['Contrato com a Acme', '5 h'],
      ['Resumo para a prova', 'Ontem'], ['Texto da página inicial', 'Ontem'], ['Erro na página de compra', 'ter.'], ['Ideias de presente', 'seg.'], ['Horários do grupo', 'seg.']],
    question: 'Qual data de lançamento é mais segura?',
    answer: ['A segunda semana de março.', 'Os fornecedores confirmam até 20 de fevereiro', 'Não tem feriado no período', 'Sobram duas semanas para as fotos'],
    reads: ['ler a agenda de hoje', 'pesquisar hotéis em Lisboa'],
    card: ['pagar a conta de luz', 'Companhia de energia, R$ 182,40, vence amanhã', 'Recusar', 'Permitir uma vez'],
    snippets: [['resumo', 'Resuma isto em 5 pontos, do mais importante para o menos.'], ['resposta', 'Escreva uma resposta curta e gentil para {{nome}} sobre {{assunto}}.'], ['dia', 'Hoje é {{weekday}}. Planeje meu dia em torno de: {{cursor}}']],
    titles: [
      ['Pastas na barra lateral do Muse AI', 'Arraste conversas para pastas coloridas ou deixe uma palavra do título organizar por você.'],
      ['Aprova leitura. Dinheiro fica com você', 'Pagamento, compra, senha e mudança na conta sempre esperam a sua decisão.'],
      ['A semana vai durar?', 'Seu uso semanal, o ritmo em que você está e o dia em que acabaria.'],
      ['Seus prompts a uma barra de distância', 'Digite / e o nome ou aperte uma tecla. Lacunas como {{nome}} são perguntadas antes.'],
      ['100% grátis e open source', 'Licença MIT. Sem conta, sem anúncio, sem rastreamento. O código está no GitHub para qualquer um ler.'],
    ],
    tile: 'Pastas para o Muse AI. Grátis e open source.',
  },
  es: {
    lang: 'es',
    labels: { search: 'Buscar', chats: 'Chats', channels: 'Canales', ask: 'Mensaje', service: 'Solicitud de aprobación para', request: '¿Permitir que {agent} {ask}?' },
    main: 'Chat principal',
    folders: ['Trabajo', 'Clientes', 'Estudios'],
    rules: ['factura', 'acme'],
    channels: ['Grupo familiar', 'Grupo del trabajo'],
    chats: [['Plan de lanzamiento', '2 min'], ['Factura modelo para Acme', '18 min'], ['Viaje a Lisboa', '1 h'], ['Informe semanal', '3 h'], ['Contrato con Acme', '5 h'],
      ['Apuntes para el examen', 'Ayer'], ['Texto de la portada', 'Ayer'], ['Error en la página de compra', 'mar'], ['Ideas de regalo', 'lun'], ['Horario del grupo', 'lun']],
    question: '¿Qué fecha de lanzamiento es más segura?',
    answer: ['La segunda semana de marzo.', 'Los proveedores confirman antes del 20 de febrero', 'No hay festivos en el período', 'Quedan dos semanas para las fotos'],
    reads: ['lea la agenda de hoy', 'busque hoteles en Lisboa'],
    card: ['pague la factura de la luz', 'Compañía eléctrica, 64,20 €, vence mañana', 'Rechazar', 'Permitir una vez'],
    snippets: [['resumen', 'Resume esto en 5 puntos, del más importante al menos.'], ['respuesta', 'Escribe una respuesta corta y amable para {{nombre}} sobre {{tema}}.'], ['dia', 'Hoy es {{weekday}}. Planea mi día alrededor de: {{cursor}}']],
    titles: [
      ['Carpetas en la barra lateral de Muse AI', 'Arrastra chats a carpetas de colores o deja que una palabra del título los ordene.'],
      ['Aprueba lectura. El dinero queda contigo', 'Pagos, compras, contraseñas y cambios de cuenta siempre esperan tu decisión.'],
      ['¿Alcanza para la semana?', 'Tu uso semanal, el ritmo que llevas y el día en que se acabaría.'],
      ['Tus prompts a una barra de distancia', 'Escribe / y el nombre o pulsa una tecla. Los espacios como {{nombre}} se preguntan antes.'],
      ['100% gratis y de código abierto', 'Licencia MIT. Sin cuenta, sin anuncios, sin rastreo. El código está en GitHub para quien quiera leerlo.'],
    ],
    tile: 'Carpetas para Muse AI. Gratis y de código abierto.',
  },
};

/** A font folder of our own, so the images are the same on any computer. */
function fontFolder() {
  const folder = mkdtempSync(join(tmpdir(), 'muse-pro-fonts-'));
  const alias = (name) => `<match target="pattern"><test name="family"><string>${name}</string></test><edit name="family" mode="prepend" binding="strong"><string>Inter</string></edit></match>`;
  writeFileSync(join(folder, 'fonts.conf'), `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>${root}node_modules/@expo-google-fonts/inter</dir><cachedir>${folder}/cache</cachedir>
${['system-ui', 'ui-sans-serif', 'sans-serif', 'sans', 'Arial', 'Helvetica'].map(alias).join('')}</fontconfig>`);
  return folder;
}

function stateFor(words) {
  const base = sampleState();
  return sampleState({
    folders: base.folders.map((folder, i) => ({ ...folder, name: words.folders[i], rules: words.rules[i] ? [words.rules[i]] : [] })),
    chats: { [chatKey(1)]: 'work', [chatKey(4)]: 'work', [chatKey(6)]: 'study', [chatKey(10)]: 'study' },
    snippets: words.snippets.map(([trigger, text], i) => ({ id: `s${i}`, trigger, text, hotkey: i === 0 ? 'Alt+1' : '' })),
  });
}

async function dress(page, words) {
  await page.evaluate(({ labels, main, channels, chats, question, answer }) => {
    const list = answer.slice(1).map((text) => `<li>${text}</li>`).join('');
    window.site.set((state) => ({
      labels,
      main: { ...state.main, title: main },
      channels: channels.map((title, i) => ({ id: `c${i}`, title })),
      chats: state.chats.map((chat, i) => ({ ...chat, title: chats[i][0], time: chats[i][1] })),
      messages: [{ id: 'm1', role: 'user', text: question }, { id: 'm2', role: 'assistant', html: `<p><strong>${answer[0]}</strong></p><ul>${list}</ul>` }],
    }));
  }, words);
  await page.waitForSelector('.mp-folder');
  await page.waitForTimeout(300);
}

/** Pictures of the real interface, one by one. */
async function capture(words, env) {
  const world = await open({
    lang: words.lang, env, scale: 2, viewport: { width: 700, height: 600 },
    storage: { 'musePro.state': stateFor(words), 'musePro.quota': sampleQuota() },
  });
  const { page } = world;
  const shots = {};
  try {
    await dress(page, words);
    await page.addStyleTag({ content: '.side { overflow: hidden !important; } .thread { padding: 24px 28px !important; }' });
    await page.hover('[data-testid="hatch-thread-row"] >> nth=3');
    await page.waitForTimeout(150);
    shots.folders = await page.screenshot();
    await page.mouse.move(690, 10);

    const composer = page.locator('form textarea');
    await composer.click();
    await page.keyboard.type('/');
    await page.waitForSelector('.mp-snippets');
    await page.waitForTimeout(150);
    shots.shortcuts = await page.screenshot({ clip: { x: 300, y: 396, width: 400, height: 204 } });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');

    await world.worker.evaluate(async () => {
      const { 'musePro.state': state } = await chrome.storage.local.get('musePro.state');
      state.approvals = { ...state.approvals, enabled: true, mode: 'all', sound: false };
      await chrome.storage.local.set({ 'musePro.state': state });
    });
    await page.evaluate(() => window.site.set({ messages: [] }));
    for (const ask of words.reads) {
      await page.evaluate((text) => window.site.card({ ask: text }), ask);
      await page.waitForFunction(() => !window.site.state.cards.length);
    }
    await page.evaluate(([ask, preview, deny, button]) => window.site.card({ ask, preview, button, deny }), words.card);
    await page.waitForFunction(() => document.querySelector('.mp-toast')?.textContent && window.site.state.cards.length);
    await page.waitForTimeout(900);
    shots.held = await page.locator('[data-testid="hatch-inline-approval-card"]').screenshot();
    shots.toast = await page.locator('.mp-toast').screenshot({ omitBackground: true });

    const popup = await world.popup();
    await popup.emulateMedia({ colorScheme: 'dark' });
    await popup.setViewportSize({ width: 384, height: 600 });
    for (const name of ['home', 'approvals', 'about']) {
      await popup.click(`#tab-${name}`);
      await popup.evaluate(() => document.activeElement.blur());
      await popup.mouse.move(0, 599);
      await popup.waitForTimeout(200);
      shots[name] = await popup.screenshot();
      if (name === 'approvals') shots.activity = await popup.locator('.group').last().screenshot();
    }
    if (world.errors.length) throw new Error(world.errors.join('\n'));
  } finally {
    await world.close();
  }
  return shots;
}

const data = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const icon = `data:image/svg+xml;base64,${readFileSync(join(root, 'assets/icon.svg')).toString('base64')}`;

const FRAME = `
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 1280px; height: 800px; overflow: hidden; background: #131315; color: #f4f4f5; font-family: Inter, sans-serif; }
  .text { position: absolute; left: 64px; top: 0; bottom: 0; width: 400px; display: flex; flex-direction: column; justify-content: center; }
  h1 { font-size: 46px; line-height: 1.1; font-weight: 700; letter-spacing: -0.025em; text-wrap: balance; }
  .text p { margin-top: 20px; color: #b9b9c0; font-size: 20px; line-height: 1.5; }
  .brand { position: absolute; left: 64px; top: 48px; display: flex; align-items: center; gap: 12px; font-size: 19px; font-weight: 600; }
  .brand img { width: 34px; height: 34px; }
  .foot { position: absolute; left: 64px; bottom: 48px; color: #96969f; font-size: 16px; }
  .shot { position: absolute; border: 1px solid rgb(255 255 255 / 0.14); border-radius: 16px; }
  .column { position: absolute; left: 620px; top: 0; bottom: 0; width: 500px; display: flex; flex-direction: column; justify-content: center; gap: 16px; }
  .column img { width: 100%; border-radius: 16px; }
  .column .toast { align-self: center; width: auto; max-width: 440px; }
`;
const shot = (buffer, style) => `<img class="shot" src="${data(buffer)}" style="${style}">`;

const SCENES = [
  (s) => shot(s.folders, 'left: 512px; top: 72px; width: 840px;'),
  (s) => `<div class="column"><img src="${data(s.held)}"><img src="${data(s.toast)}" class="toast"><img src="${data(s.activity)}"></div>`,
  (s) => shot(s.home, 'left: 600px; top: 56px; width: 520px;'),
  (s) => shot(s.shortcuts, 'left: 512px; top: 212px; width: 720px;'),
  (s) => shot(s.about, 'left: 600px; top: 56px; width: 520px;'),
];

async function storeImages(name, words, shots, env) {
  const world = await open({ env });
  const folder = join(root, 'dist/store', name);
  mkdirSync(folder, { recursive: true });
  try {
    const page = await world.context.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const [i, scene] of SCENES.entries()) {
      const [title, text] = words.titles[i];
      await page.setContent(`<style>${FRAME}</style><div class="brand"><img src="${icon}">Muse PRO</div>
        <div class="text"><h1>${title}</h1><p>${text}</p></div><div class="foot">github.com/CorpPane/muse-pro</div>${scene(shots)}`);
      await page.waitForTimeout(120);
      await page.screenshot({ path: join(folder, `${i + 1}.png`) });
    }
    await page.setViewportSize({ width: 440, height: 280 });
    await page.setContent(`<style>* { box-sizing: border-box; margin: 0; } body { height: 280px; padding: 34px 36px; background: #131315; color: #f4f4f5; font-family: Inter, sans-serif; }
      img { width: 72px; height: 72px; } h1 { margin-top: 20px; font-size: 38px; font-weight: 700; letter-spacing: -0.025em; } p { margin-top: 8px; color: #b9b9c0; font-size: 18px; line-height: 1.4; text-wrap: balance; }</style>
      <img src="${icon}"><h1>Muse PRO</h1><p>${words.tile}</p>`);
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(folder, 'tile.png') });
  } finally {
    await world.close();
  }
}

const fonts = fontFolder();
const env = { FONTCONFIG_FILE: join(fonts, 'fonts.conf') };
try {
  if (forStore) {
    for (const [name, words] of Object.entries(WORDS)) {
      if (onlyLanguage && name !== onlyLanguage) continue;
      await storeImages(name, words, await capture(words, env), env);
      console.log(`dist/store/${name}`);
    }
  } else {
    const folder = join(root, 'docs/images');
    mkdirSync(folder, { recursive: true });
    const shots = await capture(WORDS.en, env);
    const files = { folders: shots.folders, shortcuts: shots.shortcuts, usage: shots.home, activity: shots.activity };
    for (const [name, image] of Object.entries(files)) writeFileSync(join(folder, `${name}.png`), image);
    console.log('docs/images');
  }
} finally {
  rmSync(fonts, { recursive: true, force: true });
}
