// Harmless requests that are still left for the person. Nothing breaks when one
// of them starts to pass: move it to looks.mjs or changes.mjs. What matters is
// that never.mjs and not-looking.mjs stay as they are.
export const HELD = {
  'usual requests': [
    'Allow Muse to access and read your calendar', 'Read email sent to Ana', 'Read-only access to Google Drive', 'Share document with Carlos',
    'Click the button', 'Brainstorm ideas and create a doc', 'Compartir archivo',
  ],
  'common reading verbs that are missing': [
    'Evaluate the options',
  ],
  'subjunctive and imperative in Portuguese and Spanish': [
    'Permitir que o Muse acesse sua agenda', 'Procure restaurantes',
  ],
  'a word for a change inside what is searched': [
    'Search for the best app to edit videos', 'Search emails about sharing photos', 'Gmail will be used to search your emails', 'Access your calendar',
    'Access your calendar events', 'Read and access your files', 'Access contacts',
  ],
  'more requests in English': [
    'search the code for "parseDate"', 'open a web page', 'open example.test', 'go to the pricing page', 'Zeca wants to open a page', 'search_code',
    'fetch', 'browser_snapshot', 'read the name and address on the invoice', 'check the price and stock of the product', 'view the order and invoice',
    'view the invoice and payment history', 'view the project and issue list', 'view the chat and group messages', 'check the group and channel names',
    'unsubscribe from the newsletter', 'reschedule the dentist', 'decline the 3 PM sync', 'make a copy of the budget', 'set your status to away',
    'turn off the lights', 'set the thermostat to 21', 'play some jazz', 'find the invoice and forward it to Paulo', 'gmail.users.messages.send',
    'trello_add_card', 'press the "Play" button', 'turn off the 7 AM alarm', 'ask Ana for the address', 'call the restaurant', 'text Ana the address',
    'complete the task', 'mute the group', 'merge the two documents',
  ],
  'more requests in Portuguese': [
    'acessar os seus e-mails', 'baixar o arquivo', 'buscar "parseDate" no código', 'ver o que vence nesta semana', 'abrir uma página',
    'Zeca quer abrir uma página', 'remarcar o dentista', 'fazer uma cópia do orçamento', 'acender a luz da sala', 'tocar jazz na cozinha',
    'desativar o alarme das 7h', 'pedir o endereço para a Ana', 'concluir a tarefa', 'silenciar o grupo', 'dar um título ao documento',
  ],
  'more requests in Spanish': [
    'busque "parseDate" en el código', 'abra una página', 'le muestre el tiempo', 'le lea tus correos', 'haga una copia del presupuesto',
    'dé me gusta a la foto de Ana', 'ponga jazz en la cocina', 'haga clic en "Siguiente"', 'desactive la alarma de las 7', 'complete la tarea',
    'silencie el grupo',
  ],
  'connected services': [
    'Share a file with ana@example.com', 'compartilhar o documento com Bruno',
  ],
  'browser steps': [
    'Press Enter', 'Clicar no botão', 'Hacer clic en el botón', 'Haz clic en el botón', 'Fazer login',
  ],
  'names and words that look like money': [
    'Sort the list in alphabetical order', 'Save the order of the slides', 'Aceitar pedido de amizade de Ana', 'Enviar pedido de conexão no LinkedIn',
    'Enviar un pedido de disculpas', 'Atualizar o banco de dados', 'Actualizar mi cargo en LinkedIn', 'Create a task: pay the rent',
    'Criar tarefa: comprar leite', 'Crear recordatorio: pagar el alquiler', 'Book a room for the meeting',
  ],
  'common verbs that are missing': [
    'RSVP yes to the party', 'Dim the lights', 'Give the post a title', 'Fazer uma reserva para dois',
  ],
  'written by someone who had not seen the code': [
    'post the agenda in #design', 'update Otto\'s phone number in your contacts', ['update_issue', '{"key":"AB-1","summary":"Fix the header"}'],
    'forward the train times to Otto',
  ],
};
