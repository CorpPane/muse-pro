/*
 * Muse PRO: the words used to judge approval cards, in English, Portuguese and
 * Spanish. All in lowercase and without accents. The rules are in approvals.js.
 *
 * A missing word is safe: the card is left for the person, and the notice says
 * which word it was. A word in the wrong list is not. Before adding one, think
 * of the worst sentence it could be in, in the three languages, and write a
 * test with it. "Revise" and "procure" are left out for that reason: they look
 * at things in Spanish or Portuguese, and change or buy them in English, so
 * approval-text.js takes them only in a sentence that cannot be in English. A
 * thing that is also something to do, such as "place" or "invoice", goes in
 * ALSO_VERB too.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});

  const list = (...texts) => texts.join(' ').match(/\S+/g) || [];
  const words = (...texts) => new Set(list(...texts));

  /** send: sends, sending, sended... A form that does not exist does no harm. */
  function english(verb) {
    const noE = verb.replace(/e$/, '');
    const withI = verb.replace(/y$/, 'i');
    const twice = verb + verb.at(-1);
    return [verb, `${verb}s`, `${verb}es`, `${withI}es`, `${noE}ed`, `${withI}ed`, `${twice}ed`, `${noE}ing`, `${verb}ing`, `${twice}ing`];
  }

  /** enviar: envia, envie, enviou, enviando, enviado, enviara... Portuguese and Spanish at once. */
  function romance(verb) {
    const stem = verb.slice(0, -2);
    const inAr = verb.endsWith('ar');
    // publicar: publique. pagar: pague. autorizar: autorice.
    const soft = stem.replace(/c$/, 'qu').replace(/g$/, 'gu').replace(/z$/, 'c');
    const ends = inAr
      ? 'a am an ou aram aron ando ado ada ados adas e em en'
      : 'e em en a am an eu iu io eram iram ieron endo indo iendo ido ida idos idas';
    return [
      verb, ...list(ends).map((end) => (inAr && end[0] === 'e' ? soft : stem) + end),
      ...list('a ao an ia iam ian emos').map((end) => verb + end),
    ];
  }

  /** Every form of the verbs of the first two lists, and the words of the third as they are. */
  const verbs = (inEnglish, inRomance, forms = '') => new Set([
    ...list(inEnglish).flatMap(english), ...list(inRomance).flatMap(romance), ...list(forms),
  ]);

  const without = (word, set) => new Set([...set].filter((item) => item !== word));

  /** English words that are a thing or something to do: "read email", "email Ana". */
  const BOTH = words(`
    reply answer post email mail message dm text call comment report link record store share mark like play print copy
    start stop pin type press tap build open go draft log tag label note file document import export sync
    schedule request rate follow visit close archive turn enter pause star flag merge commit push pull launch
    release test set tweet repost hide update change sort title format style design draw color ask queue skip
    split fill put give take invite book order purchase charge transfer deposit refund tip bid bet trade cash bill wire
    credit debit
  `);

  /** Of a house, or of a browser. There is nothing to read in one of these. */
  const DEVICE = words(`
      door doors garage light lights lamp lamps thermostat heating heater oven stove camera cameras sensor sensors
      router vacuum plugin plugins extension extensions porta portas fechadura portao garagem luz luzes lampada
      lampadas termostato aquecedor forno sensores roteador extensao extensoes puerta puertas cerradura garaje lampara
      lamparas calentador horno camara camaras extensiones
  `);

  MP.approvalWords = Object.freeze({
    // ------------------------------------------------------------- looking

    /** Looks at things and changes nothing. */
    LOOK: words(`
      read reads reading view views viewing see sees seeing show shows showing list lists search searches searching
      find finds finding findout look looks looking lookup fetch fetches fetching check checks checking inspect inspects
      inspecting review reviews reviewing browse browses browsing query queries querying count counting summarize
      summarizes summarizing summarise analyze analyzes analyzing analyse compare compares comparing preview previews
      previewing scan scans scanning explore explores exploring monitor monitoring examine examining identify
      identifying calculate calculating gather gathering research researching scroll scrolls scrolling describe describes
      describing explain explains
    `, `
      desplazarse contar contando descrever descreva descrevendo explicar explique
      ler leia leiam leitura lendo ver veja vejam visualizar visualize visualiza visualizando mostrar mostre mostra
      mostrando exibir exiba exibe listar liste lista listando buscar busque busca buscando pesquisar pesquise pesquisa
      pesquisando procurar procura procurando encontrar encontre encontra localizar localiza achar consultar consulte
      consulta consultando verificar verifique verifica verificando conferir confira confere conferindo checar
      inspecionar inspecione revisar revisa revisando olhar olhe olhando resumir resuma resumindo analisar analise
      analisa analisando comparar compara comparando examinar calcular calcule rolar
    `, `
      leer lea lean lee leyendo lectura vea vean viendo mirar mire mira mirando muestre muestra busquen encuentre
      encuentra consulten comprobar compruebe comprueba revisen inspeccionar analizar analice analiza analizando resuman
      averiguar describir describa
    `),
    /** They look for something, so what comes after "for" can be any words. */
    SEARCH: words(`
      search searches searching look looks looking query busca pesquisa procura find finds finding findout lookup research
      researching buscar busque busquen buscando pesquisar pesquise pesquisando procurar procurando encontrar encontre
      encontra
    `),
    /** The ones that need no "for". "Search campaign" is not a search for a campaign. */
    FINDS: words(`
      find finds finding findout lookup research researching buscar busque busquen buscando pesquisar pesquise pesquisando
      procurar procurando encontrar encontre encontra
    `),
    /** To someone, or on something, these are a way of sending. */
    SHOW: words('show shows showing mostrar mostre mostra mostrando exibir exiba exibe muestre muestra'),
    LIST: words('list lists listar liste lista listando'),
    SUM_UP: words(`
      summarize summarizes summarizing summarise extract extracts extracting resumir resuma resumindo resuman extrair
      extrai extraia extraer extrae extraiga
    `),
    /** With an account or a phone number, these are how someone proves who they are. */
    VERIFY: words('verificar verifique verifica verificando comprobar compruebe comprueba'),
    /** Reading or not, depending on what: "get the weather", "get two tickets", "extraer dinero". */
    GET: words(`
      get gets getting retrieve retrieves retrieving extract extracts extracting obter obtenha obtem obtendo extrair
      extrai extraia obtener obtenga obtiene obteniendo extraer extrae extraiga
    `),
    /** Says that a tool will be used, not what for. As a thing, "access" is something that is given. */
    USE: words(`
      use uses access accesses accessing usar usa utilizar utilize utiliza utilice acessar acesse acessa acessando acesso
      acessos acceder acceda accede accediendo acceso accesos
    `),

    // ------------------------------------------------------------ changing

    BOTH,
    /** "Muse posts it" or "read the posts". */
    PLURAL: new Set([...BOTH].flatMap((word) => [`${word}s`, `${word}es`, word.replace(/y$/, 'ies')]).filter((word) => !BOTH.has(word))),
    /** Ordinary changes, in any form. What they change has to be in OBJECT. */
    CHANGE: new Set([...[...BOTH].flatMap(english), ...verbs(`
      send resend publish create add make generate write compose edit modify rename replace save move upload download
      reschedule postpone unarchive unmark unpin mute unmute assign unassign reopen restore convert
      translate transcribe forward attach insert append organize organise rearrange reorder fix correct prepare
      duplicate crop resize compress rotate combine react rsvp snooze capture load drag paste hover click select choose
      navigate refresh reload wait tell notify remind respond unfollow confirm approve accept decline reject submit
      complete finish reserve
    `, `
      enviar mandar responder publicar postar criar adicionar incluir inserir gerar escrever redigir rascunhar editar alterar
      modificar mudar trocar renomear mover copiar substituir definir salvar gravar subir baixar importar exportar
      iniciar aplicar abrir navegar visitar voltar clicar digitar preencher selecionar escolher agendar reagendar
      remarcar adiar marcar reservar aceitar recusar rejeitar arquivar desarquivar fixar desafixar
      reagir silenciar atribuir fechar reabrir pausar converter traduzir transcrever convidar encaminhar reenviar compartilhar
      comentar curtir anexar restaurar notificar lembrar avisar atualizar organizar ordenar corrigir preparar
      carregar pressionar arrastar soltar colar tocar colocar duplicar confirmar aprovar finalizar concluir
      crear agregar anadir insertar generar escribir redactar cambiar renombrar reemplazar sustituir guardar bajar
      descargar fijar reaccionar volver teclear pulsar rellenar seleccionar programar reprogramar posponer aplazar aceptar rechazar
      archivar desarchivar asignar cerrar convertir traducir transcribir invitar compartir adjuntar recordar
      actualizar corregir cargar presionar desplazar pegar poner aprobar terminar
    `, `
      sent written wrote made rewritten chosen chose told gone went given gave taken took built hidden
      creation criacao edicao alteracao atualizacao agendamento creacion edicion actualizacion
      abra abre aberto abierto escrito refeito feito fez faz fazer faca fazendo fara farao hacer haz haga hace haciendo
      hecho hara haran inclui cierre cierra recuerde recuerda traduz traduza traduzca pon ponga pone puesto aprueba
      apruebe elegir elija elige vuelve vuelva mueve mueva muevan seguir siga segue sigue
    `)]),

    /** They make sense with nothing after them: "reply". */
    REPLY: verbs('reply respond answer wait load refresh reload', 'responder'),
    /** They make sense without saying what, if they say where: "post to Instagram", "go back". */
    ALONE: verbs('post publish write comment go navigate react follow rsvp hover',
      'publicar postar escrever comentar navegar voltar reagir escribir reaccionar volver'),
    /** What they send is content: the text of a message may talk about anything. */
    SEND: verbs(`
      send resend reply respond answer post publish write compose comment email mail message text dm tweet repost share
      forward draft
    `, `
      enviar mandar responder publicar postar escrever redigir rascunhar comentar compartilhar encaminhar reenviar
      escribir redactar compartir
    `, 'sent written'),
    /** What carries it. The words inside one of these do nothing by themselves. */
    LETTER: words(`
      message messages email emails mail mails dm dms text texts reply replies answer answers comment comments post posts
      story stories tweet tweets
      mensagem mensagens resposta respostas comentario comentarios publicacao publicacoes postagem
      mensaje mensajes correo correos respuesta respuestas publicacion publicaciones historia historias
    `),
    /** They may be followed by a person. */
    PEOPLE: verbs('email mail message text dm call tell ask notify remind invite answer follow unfollow',
      'avisar convidar lembrar notificar perguntar responder invitar recordar preguntar', 'recuerde recuerda'),
    INVITE: verbs('invite', 'convidar invitar'),
    REMIND: verbs('remind', 'lembrar recordar', 'recuerde recuerda'),
    ADD: verbs('add', 'adicionar incluir agregar anadir'),
    /** Pressing something does whatever is written on it. */
    PRESS: verbs('click tap press', 'clicar pressionar pulsar presionar'),
    SELECT: verbs('select choose', 'selecionar escolher seleccionar', 'elegir elija elige'),
    OPEN: verbs('open visit', 'abrir visitar', 'abra abre'),
    /** To open one of these is to look at it. */
    READABLE: words(`
      page document doc file folder email message thread chat conversation spreadsheet sheet presentation note notes
      calendar inbox article report site website album photo picture image video pdf results
      pagina documento arquivo pasta mensagem conversa planilha apresentacao nota notas agenda calendario artigo relatorio
      foto imagem resultados
      archivo carpeta correo mensaje conversacion hoja presentacion bandeja articulo informe sitio imagen
    `),
    /** What goes with these is a new thing of the person's own. */
    CREATE: verbs('create add make generate write draft prepare schedule',
      'criar adicionar gerar escrever redigir preparar agendar marcar crear agregar anadir generar escribir redactar programar'),
    /** They start something bigger than what they name. */
    STARTS: verbs('push pull merge commit launch release import sync build test', 'importar'),

    // Each of these goes with only some things. approvals.js has the pairs.
    GIVE: verbs('give', '', 'gave given'),
    MOVE: verbs('move', 'mover', 'mueve mueva muevan'),
    FOLLOW: verbs('follow', 'seguir', 'siga segue sigue'),
    /** "Do the task" says nothing. */
    DO: verbs('make complete finish', 'concluir finalizar terminar', 'made do does fazer faz faca fazendo hacer haz haga hace haciendo'),
    CLOSE: verbs('close', 'fechar cerrar', 'cierra cierre'),
    CLOSABLE: words(`
      tab tabs page window menu dialog popup issue task reminder conversation chat thread file document spreadsheet
      aba abas pagina janela tarefa lembrete conversa arquivo documento planilha
      pestana pestanas ventana tarea recordatorio conversacion archivo hoja incidencia
    `),
    /** What stops can be a song, or a whole site. */
    HALT: verbs('stop pause mute hide restore', 'pausar silenciar restaurar'),
    PLAYED: words(`
      song songs music video timer playlist podcast episode conversation chat thread channel
      musica temporizador conversa canal cancion conversacion
    `),
    /** They hold many other things. Whoever is given one sees all of them. */
    SPACE: words(`
      folder folders repository repositories repo repos project projects calendar channel channels group groups site website
      websites workspace pasta pastas repositorio repositorios projeto projetos agenda calendario canal canais grupo grupos
      carpeta carpetas proyecto proyectos canales sitio sitios
    `),
    MEMBER: words('contact contacts member members contato contatos membro membros contacto contactos miembro miembros'),
    /** "Replace the text with nothing" deletes it. */
    EMPTY: words('nothing blank empty nada vazio vazia vacio vacia'),
    /** They say yes or no to something, or start it. */
    YES: verbs('confirm approve accept decline reject submit complete finish start apply', `
      confirmar aprovar aceitar recusar rejeitar finalizar concluir aplicar iniciar aceptar rechazar aprobar terminar
    `, 'aprueba apruebe'),
    /** A meeting is only with someone. A table, a room or a trip is a promise to a business. */
    BOOK: verbs('book reserve', 'reservar'),
    /** They let other people see something. */
    SHARE: verbs('share publish post repost tweet', 'compartilhar publicar postar compartir'),
    /** They put something in the place of what was there. */
    FIX: verbs('fix correct replace', 'corrigir corregir substituir reemplazar sustituir'),
    /** Of many things at once, they are for the person. "Change my email" is about an account. */
    MODIFY: verbs('change update edit modify set forward resend',
      'alterar mudar trocar atualizar editar modificar cambiar actualizar encaminhar reenviar'),

    // -------------------------------------------------------------- things

    /** Fine to change, one at a time. */
    OBJECT: words(`
      message messages email emails mail reply replies answer answers comment comments post posts story stories reel
      reels photo photos picture pictures image images video videos clip file files folder folders document documents
      doc docs pdf note notes task tasks todo reminder reminders event events meeting meetings appointment call calls
      list lists item items page pages tab tabs link links button buttons menu text texts title titles description
      caption label labels tag tags draft drafts spreadsheet spreadsheets sheet sheets slide slides presentation album
      albums playlist playlists song songs music alarm alarms timer timers notification notifications chat chats
      conversation conversations thread threads project projects issue issues branch result results summary summaries
      report reports calendar site website websites repository channel channels group groups newsletter newsletters
      row rows column columns cell cells table chart screenshot copy entry entries box field fields word words
      paragraph article articles option options invitation invitations invite form tweet contact contacts typo typos
      itinerary recipe recipes checklist section sections header headers headline headlines chapter chapters essay
      essays template templates graph graphs poll formula formulas bug bugs status priority deadline deadlines
    `, `
      mensagem mensagens resposta respostas comentario comentarios publicacao publicacoes postagem historia foto fotos
      imagem imagens arquivo arquivos pasta pastas documento documentos nota notas tarefa tarefas lembrete lembretes
      evento eventos reuniao reunioes compromisso compromissos ligacao lista listas pagina paginas aba abas botao
      texto textos titulo titulos descricao legenda etiqueta etiquetas rascunho rascunhos planilha planilhas
      apresentacao musica musicas alarme alarmes temporizador notificacao notificacoes conversa conversas projeto
      projetos resultado resultados resumo resumos relatorio relatorios agenda calendario grupo grupos canal mesa
      linha linhas coluna captura copia artigo artigos opcao opcoes convite convites formulario contato contatos
      roteiro receita receitas secao secoes cabecalho manchete manchetes capitulo capitulos redacao modelo modelos
      tabela tabelas grafico graficos fila boletim boletins colunas enquete prioridade prazo prazos
    `, `
      mensaje mensajes correo correos respuesta respuestas publicacion publicaciones historia historias imagen
      imagenes archivo archivos carpeta carpetas tarea tareas recordatorio recordatorios reunion reuniones cita
      llamada enlace enlaces boton descripcion borrador borradores hoja hojas presentacion cancion canciones alarma
      notificacion notificaciones conversacion conversaciones proyecto proyectos resumen resumenes informe informes
      sitio articulo articulos opcion opciones invitacion invitaciones contacto contactos itinerario receta recetas
      seccion secciones encabezado titular titulares plantilla plantillas tabla tablas grafica graficas filas columna
      columnas boletin boletines incidencia incidencias citas prioridad plazo plazos pestana pestanas
    `),
    /** Saying yes to one of these is small. */
    SMALL: words(`
      event meeting appointment invitation invite call task reminder timer notification issue
      evento reuniao compromisso convite ligacao tarefa lembrete temporizador notificacao
      reunion cita invitacion llamada tarea recordatorio notificacion incidencia
    `),
    /** Someone can be invited to one of these. Anything else would be giving access. */
    GATHERING: words(`
      event meeting appointment call lunch dinner party evento reuniao compromisso ligacao almoco jantar festa reunion
      cita llamada almuerzo cena fiesta
    `),
    BOOKED: words('event meeting call evento reuniao ligacao reunion llamada'),
    /** What is written in one of these is for the person: a note about a payment pays nothing. */
    NOTEPAD: words(`
      note notes event meeting reminder document doc list summary draft report spreadsheet presentation slide comment
      nota notas evento reuniao lembrete documento lista resumo rascunho relatorio planilha apresentacao comentario
      reunion recordatorio resumen borrador informe hoja presentacion
    `),
    /** Sending one of these says yes to whatever is written in it. */
    FORM: words('form forms formulario formularios'),
    /** Made to be seen by others. A document or a folder that is shared is access that is given. */
    CONTENT: words(`
      post story reel article photo picture image video clip link song tweet reply comment message
      postagem publicacao historia artigo foto imagem musica resposta comentario mensagem
      publicacion articulo imagen enlace cancion respuesta mensaje
    `),
    /** What can be corrected or replaced without breaking something. */
    TEXTUAL: words(`
      text title titles typo typos paragraph word words sentence description caption name spelling grammar
      texto titulo titulos paragrafo palavra palavras legenda descricao nome parrafo palabra palabras descripcion nombre
    `),
    /** "Change the name of the document" changes the document. */
    PART: words('name status priority color size format nome prioridade cor tamanho formato nombre estado prioridad'),
    /** To publish here is to let anyone see it. */
    ONLINE: words('web internet online site website production store loja tienda sitio'),
    /** Labels that only turn a page. */
    TURN: words('next previous back proximo proxima anterior siguiente'),
    /** What is pressed, without saying what it does. */
    PRESSED: words(`
      button buttons link links option options item items box field element icon
      botao enlace enlaces opcao opcoes boton opcion opciones
    `),
    /** Two people have these: "messages with Ana". With anything else, "with Ana" is talking to her. */
    BETWEEN: words(`
      message messages dm dms email emails mail thread threads conversation conversations chat chats meeting meetings call
      calls event events appointment history
      mensagem mensagens conversa conversas reuniao reunioes evento eventos ligacao compromisso compromissos historico
      mensaje mensajes correo correos conversacion conversaciones reunion reuniones cita llamada historial
    `),
    /** To do something "by" one of these is to send it. */
    CHANNEL: words(`
      phone email mail sms text message chat call voice slack whatsapp telegram
      telefone telefono mensagem mensaje correo ligacao llamada
    `),
    /**
     * Things that are also something to do, in one of the three languages: "check the prices and place orders",
     * "busca vuelos y reserva". After "and", a comma or a dash they are taken as something to do.
     */
    ALSO_VERB: words(`
      address alarm auction balance bank blog board booking box branch brief budget caption card cart channel chart
      chat clip contact contract cost deal detail direct discount donation escrow expense field forecast form free
      friend fund group invoice issue language lease loan lyft map mortgage name number offer package page payment
      paypal phone photo picture place plan podcast price profile project purchase question quote rating renewal
      reservation route row screenshot second setting site size slide slot source stock subject table task tax taxi
      team thread ticket top total tracking train trial uber venmo version video withdrawal word zelle better value
      figure feature feed score match shop garden grade survey interview resume shift step exercise sleep sprint rain
      snow wind pace speed house home room water plant fish pet gift coffee light lamp lock gate partner nurse section
      header bug poll graph template recipe parking alert goal lab heart mechanic volunteer dog father mother plugin
      proxy vacuum container bucket autopay whitelist blacklist allowlist blocklist
    `, `
      agenda bizum captura cita cobro completa completo conta conversa copia corta coste cuenta detalhe detalle doacao
      donacion enlace entrega estorno etiqueta factura fatura filme importe informe legenda libre livre nombre nota
      noticia oferta pagamento pago parcela pergunta pix pregunta reembolso renovacao renovacion resena reserva retiro
      rota saque taxa telefone transferencia meta prova entrevista alerta planta cena vacina casa forno porta modelo
      tabela receita enquete receta encuesta vacuna cocina regalo tabla plantilla
    `),
    /** The ones that are only a thing when they close a list: "the title, date and place". */
    AT_END: words(`
      address balance caption channel chart cost detail email forecast group link mail map name number photo picture place
      plan price profile rating route size team title total version video
      agenda detalhe detalle legenda nombre nota noticia
    `),
    /** "Email Bill" and "email the bill" are different things. */
    ALSO_NAME: words('bill mark'),
    EVERYONE: words('everyone everybody anyone anybody'),
    PERSON: words(`
      team family boss manager customer client customers clients colleague colleagues friend friends mom dad seller
      sellers buyer buyers doctor dentist teacher teachers professor landlord landlady neighbor neighbors neighbour
      neighbours accountant lawyer plumber electrician mechanic babysitter therapist nurse vet supplier suppliers
      vendor vendors provider partner partners roommate roommates coworker coworkers brother sister wife husband
      daughter parents kids cousin aunt uncle grandma grandpa grandmother grandfather girlfriend boyfriend volunteer
      volunteers
    `, `
      equipe familia chefe cliente clientes colega colegas amigo amiga amigos mae pai vendedor vendedora vendedores
      medico medica dentista professora professores vizinho vizinha vizinhos contador contadora advogado advogada
      encanador eletricista mecanico baba terapeuta enfermeira veterinario veterinaria fornecedor fornecedores
      parceiro parceira parceiros irmao irma irmaos esposa marido filho filha filhos primo prima tia tio avo namorada
      namorado sindico sindica
    `, `
      equipo jefe companero companeros madre padre profesor profesora profesores vecino vecina vecinos abogado abogada
      plomero fontanero electricista enfermera proveedor proveedores socio socia hermano hermana hermanos esposo hijo
      hija hijos padres abuela abuelo novia novio casero
    `),
    /** Known, besides the ones above. Fine to look at. */
    THING: words(`
      inbox contacts contact people person review reviews rating ratings product products weather forecast temperature
      map maps place places location direction directions route routes way restaurant restaurants hotel hotels flight
      flights train trains bus airport offer offers profile profiles follower followers attachment attachments history
      activity activities detail details information info data status stats statistics metric metrics analytics total
      totals number numbers content contents subject name names category categories repositories insights sales repo
      repos commits branches availability slot slots member members news blog podcast movie movies game games response
      responses question questions idea ideas topic topics app apps job jobs calendars delivery tracking directory
      directories path version versions language size url view views search searches preview previews board boards
      deal deals traffic statement statements source spelling grammar sentence icon element mentions catalog readme
      value values figure figures dashboard dashboards feature features feed feeds score scores scoreboard standings
      match matches player players league championship tournament city cities country countries street streets
      neighborhood museum museums beach beaches shop shops supermarket pharmacy trip trips luggage room rooms house
      home kitchen garden class classes course courses lesson lessons homework exam exams grade grades assignment
      assignments school college university syllabus quiz deadline deadlines milestone milestones roadmap proposal
      proposals feedback survey surveys candidate candidates resume resumes cv interview interviews shift shifts goal
      goals objective objectives sprint backlog error errors warning warnings alert alerts lab sleep step steps heart
      workout workouts exercise exercises symptom symptoms allergy calories nutrition humidity wind rain snow sunrise
      sunset tide tides moon pace distance speed battery magazine magazines newspaper series episode episodes season
      chapter parking vacancy vacancies gate gates level levels spam junk party birthday lunches shipment priority
      dialog popup
    `, `
      caixa entrada contato contatos pessoa pessoas avaliacao avaliacoes produto produtos clima temperatura previsao
      mapa mapas lugar lugares local locais localizacao rota rotas caminho restaurante restaurantes hoteis voo voos
      trem onibus aeroporto oferta ofertas perfil perfis seguidor seguidores anexo anexos historico atividade
      atividades detalhe detalhes informacao informacoes dados estatistica estatisticas metrica metricas numero
      numeros conteudo conteudos assunto nome nomes categoria categorias disponibilidade canais membro membros noticia
      noticias livro livros filme filmes jogo jogos pergunta perguntas ideia ideias aplicativo entrega entregas versao
      idioma tamanho sites itens tela atualizacoes vaga vagas vendas repositorio repositorios transito extrato
      extratos prazo palavra palavras paragrafo placar painel paineis meta metas etapa etapas fase fases pontuacao
      partida partidas gol gols jogador jogadores campeonato liga torneio classificacao cidade cidades pais paises rua
      ruas bairro museu museus praia praias loja lojas supermercado mercado mercados farmacia farmacias padaria
      estacionamento metro trajeto viagem viagens mala malas quarto quartos casa cozinha jardim aula aulas curso
      cursos prova provas exame exames licao licoes escola faculdade universidade prazos proposta propostas curriculo
      curriculos entrevista entrevistas turno turnos objetivo objetivos erro erros alerta alertas sono passos treino
      treinos exercicio exercicios sintoma sintomas alergia calorias umidade vento chuva neve mare mares lua
      velocidade distancia bateria jornal jornais revista revistas serie episodio episodios janela janelas nivel
      niveis quadro quadros negocio negocios festa aniversario
    `, `
      bandeja contacto contactos persona personas resena resenas producto productos tiempo pronostico ubicacion ruta
      rutas camino vuelo vuelos tren trenes autobus aeropuerto adjunto adjuntos historial actividad actividades
      detalle detalles informacion datos estado estadisticas contenido nombre nombres categorias canales miembro
      miembros libro libros pelicula peliculas juego juegos pregunta preguntas aplicacion tamano sitios pantalla
      actualizaciones empleo empleos movimientos disponibilidad trafico tablero hoteles palabra palabras parrafo
      marcador marcadores panel paneles puntuacion partido partidos goles jugador jugadores torneo clasificacion ciudad ciudades
      calle barrio museo museos playa playas tienda tiendas panaderia trayecto viaje viajes maleta maletas habitacion
      habitaciones cocina jardin clase clases examen leccion lecciones escuela colegio universidad plazo plazos
      propuesta propuestas encuesta encuestas curriculum vacante vacantes errores fallo fallos sueno pasos
      entrenamiento entrenamientos ejercicio ejercicios humedad viento lluvia nieve marea mareas luna velocidad
      periodico periodicos ventana ventanas niveles rama ramas envio fiesta cumpleanos
    `),
    /** Things that are held in the hand. To "get" one, or to "list" it, is to buy it or to sell it. */
    GOODS: words(`
      food lunch dinner breakfast meal meals snack snacks groceries milk bread egg eggs coffee tea water wine beer
      pizza cake fruit vegetables rice meat chicken fish cheese medicine medicines medication medications prescription
      prescriptions vaccine clothes shoes gift gifts furniture car cars bike bikes motorcycle dog dogs cat cats pet
      pets plant plants laptop laptops package packages parcel parcels seat seats
    `, `
      comida almoco jantar cafe lanche leite pao ovos arroz feijao carne frango peixe queijo fruta frutas verduras
      bolo agua vinho cerveja remedio remedios medicamento medicamentos vacina roupa roupas sapato sapatos presente
      presentes moveis carro carros moto bicicleta cachorro cachorros gato gatos planta plantas pacote pacotes assento assentos
    `, `
      almuerzo cena desayuno merienda leche pan huevos frijoles pollo pescado queso pastel vino cerveza medicina
      medicinas vacuna ropa zapato zapatos regalo regalos muebles coche coches auto perro perros paquete paquetes asiento asientos
    `),
    TIME: words(`
      today tomorrow yesterday tonight week weeks weekend month months year years day days hour hours minute minutes date
      dates time times monday tuesday wednesday thursday friday saturday sunday january february march april june july
      august september october november december morning afternoon evening night noon midnight am pm
      hoje amanha ontem semana semanas mes meses ano anos dia dias hora horas horario horarios minuto minutos data datas
      tempo segunda terca quarta quinta sexta sabado domingo feira janeiro fevereiro marco abril maio junho julho agosto
      setembro outubro novembro dezembro manha tarde noite
      hoy manana ayer lunes martes miercoles jueves viernes enero febrero marzo mayo junio julio septiembre octubre
      noviembre diciembre noche
    `),
    /** "List the inbox" says what is in it. Of anything else, "list" needs a plural: "list my bike" sells it. */
    HOLDER: words(`
      inbox calendar history activity content data information info directory team mail music
      agenda calendario historico atividade conteudo equipe caixa historial actividad contenido equipo bandeja
    `),
    /** A review of one of these is something that is written: "review the restaurant". */
    RATED: words(`
      request restaurant hotel product place app movie game book seller driver host shop course museum beach recipe
      restaurante produto lugar local aplicativo filme jogo livro vendedor loja curso museu praia receita
      producto aplicacion pelicula juego libro tienda museo playa receta
    `),
    /** "Get the task done", "get the answer from Ana": there is something to do, or someone to ask. */
    GOT: words('done ready started going pronto listo'),
    ASKED: words(`
      answer answers response responses confirmation approval feedback availability quote price prices
      resposta respostas confirmacao aprovacao disponibilidade respuesta respuestas confirmacion aprobacion disponibilidad
      preco precos precio precios
    `),
    /** To "get" one of these is to order it, or to be given it. */
    ORDERED: words(`
      account accounts hotel hotels flight flights train trains bus restaurant restaurants product products app apps game
      games book books follower followers ticket tickets reservation reservations booking bookings uber lyft taxi cab
      airbnb premium membership memberships subscription loan loans credit credits card cards bill check cash money fund funds
      coupon coupons domain domains bitcoin btc eth crypto
      discount voucher vouchers trial trials refund refunds quote plan plans permission permissions role roles rights
      conta contas hoteis voo voos trem passagem passagens produto produtos aplicativo livro ingresso ingressos cartao
      emprestimo cupom cupons desconto reembolso credito plano planos assinatura permissao dinheiro seguidores
      cuenta cuentas vuelo vuelos billete billetes producto productos entrada entradas tarjeta prestamo cupon descuento
      permiso dinero efectivo reserva
    `),
    /** "Get directions to the airport" only asks for them. "Get the report to Ana" sends it. */
    ROUTE: words('directions route routes options rota rotas opcoes ruta rutas opciones'),
    /** After one of these, "to" and "para" belong to the thing: "flights to Lisbon", "replies to Ana". */
    WITH_TO: words(`
      flight flights train trains bus route routes direction directions way trip trips replies responses answers comments
      weather forecast
      voo voos passagem passagens trem onibus rota rotas caminho viagem viagens respostas clima previsao
      vuelo vuelos tren trenes autobus ruta rutas camino viaje viajes respuestas tiempo pronostico
    `),

    // ----------------------------------------------- never without the person

    /** Moves money, or promises to. */
    MONEY: without('done', verbs(`
      pay repay prepay buy sell spend lend borrow donate subscribe unsubscribe invest wager reimburse redeem remit
      withdraw topup upgrade downgrade renew preorder rent hire boost sponsor outbid checkout payout
    `, `
      pagar comprar vender cobrar transferir sacar depositar reembolsar estornar doar assinar contratar investir apostar
      parcelar quitar renovar encomendar adquirir alugar emprestar gastar faturar impulsionar patrocinar
      retirar donar suscribir invertir encargar alquilar prestar facturar impulsar promocionar canjear abonar domiciliar
    `, `
      paid bought sold spent lent ordering ordered purchasing purchased charging charged transferring transferred
      depositing deposited refunding refunded billing billed wired credited debited
      pedir pide pida pidan pidio pidiendo peca pedindo invierte invierta renueva renueve transfiere transfiera transfira
      suscriba alquile
      payer acheter commander bezahlen zahlen kaufen bestellen uberweisen pagare acquistare acquista ordina betalen kopen
      bestel
    `)),
    /** About money. Fine to look at. Any other request that names one waits. */
    MONEY_NOUN: words(`
      order orders purchase purchases charge charges transfer transfers deposit deposits refund refunds tip tips bid bids
      bet bets trade trades cash bill bills wire wires credit credits debit debits payment payments transaction
      transactions invoice invoices subscription subscriptions cart money fund funds crypto bitcoin btc eth usdt usdc
      wallet paypal stripe venmo zelle revolut iban trial trials donation donations bank payroll salary budget budgets
      expense expenses price prices loan loans mortgage escrow tax taxes stock stocks balance coupon coupons discount
      voucher vouchers receipt receipts cost costs card cards premium membership memberships ad ads auction withdrawal
      withdrawals renewal renewals autopay fee fees booking bookings reservation reservations ticket tickets uber lyft
      taxi cab airbnb plan plans fare quote amount amounts currency
    `, `
      pagamento pagamentos transacao transacoes fatura faturas cobranca cobrancas assinatura assinaturas pedido
      pedidos carrinho compras dinheiro saldo carteira reembolso reembolsos estorno estornos doacao doacoes parcela
      parcelas mensalidade mensalidades pix boleto boletos banco despesa despesas preco precos orcamento orcamentos
      emprestimo imposto impostos cupom cupons desconto recibo recibos custo credito debito cartao cartoes anuncio
      anuncios transferencia transferencias saque saques deposito depositos renovacao ingresso ingressos passagem
      passagens plano planos taxa taxas salario reserva reservas valor moeda favorecido valores
    `, `
      pago pagos transaccion transacciones factura facturas cobro cobros cargo cargos suscripcion suscripciones carrito
      dinero cartera donacion donaciones cuota cuotas bizum gasto gastos precio precios presupuesto presupuestos prestamo
      impuesto impuestos cupon descuento coste tarjeta tarjetas renovacion entradas retiro tarifa billete billetes
      importe moneda beneficiario
      paiement facture achat abonnement virement zahlung rechnung zahlungspflichtig kostenpflichtig uberweisung ordine
      bestelling
    `),
    DEVICE,
    /** About who can do what, who the person is, or what runs by itself. Fine to look at, never to change. */
    POWER: new Set([...DEVICE, ...words(`
      account accounts username permission permissions privilege privileges rights role roles admin admins
      administrator administrators owner owners ownership editor editors collaborator collaborators visibility public
      anyone everyone anybody everybody behalf superuser recovery device devices organization organisation workspace
      workspaces setting settings privacy security identity contract contracts agreement agreements terms lease nda
      policy user users address addresses phone session sessions terminal console shell script scripts sql javascript
      bash cron crontab webhook webhooks database databases server servers production allowlist whitelist blocklist
      blacklist firewall domain domains dns backup backups konto compte instance instances cluster clusters container
      containers pipeline pipelines workflow workflows environment environments bucket buckets proxy vpn certificate
      certificates automation automations integration integrations
    `, `
      conta contas permissao permissoes privilegio privilegios papel administrador administradora administradores
      proprietario proprietaria editora editores visibilidade publico qualquer recuperacao dispositivo dispositivos
      organizacao configuracao configuracoes privacidade seguranca identidade contrato contratos acordo acordos termo
      termos consentimento usuario usuarios endereco enderecos telefone celular sessao sessoes servidor servidores
      producao dominio instancia instancias ambiente ambientes certificado certificados automacao automacoes
      integracao integracoes
    `, `
      cuenta cuentas permiso permisos rol administradoras propietario propietaria visibilidad cualquiera recuperacion
      organizacion configuracion privacidad seguridad identidad acuerdo acuerdos terminos condiciones consentimiento
      direccion direcciones telefono sesion sesiones entorno entornos automatizacion automatizaciones integracion
      integraciones
    `)]),
    /** Deletes something, lets something in, runs or switches something, or cannot be taken back. */
    HANDS: verbs(`
      delete remove erase trash discard clear drop reset enable disable activate deactivate toggle connect disconnect
      unlink authorize authorise grant revoke install uninstall register run execute deploy agree cancel lock
      unlock undo trim shred ban unban suspend destroy expel evict
      consent sign enroll join leave overwrite wipe kill terminate purge impersonate block unblock vote login logout
      checkin claim escalate
    `, `
      excluir apagar remover deletar ativar desativar habilitar desabilitar conectar desconectar vincular desvincular
      sincronizar conceder revogar autorizar instalar desinstalar executar rodar implantar registrar cadastrar concordar
      entrar sair encerrar bloquear desbloquear sobrescrever redefinir resetar votar denunciar esvaziar zerar cancelar
      desmarcar trancar destrancar anular desfazer deshacer
      eliminar borrar activar desactivar restablecer otorgar revocar ejecutar desplegar sobrescribir firmar vaciar
    `, `
      signed left ran undone deletion removal cleanup cancellation cancelamento cancelacion exclusao remocao exclui eliminacion bin lixeira lixo papelera basura
    `),

    // --------------------------------------------------------------- glue

    /** Describes. Says nothing about what will be done. */
    PLAIN: words(`
      old older oldest recent unread important urgent daily weekly monthly yearly quarterly annual full whole entire
      short long quick brief detailed main general specific current previous upcoming past future second third top
      cheap cheapest lowest highest nearest closest nearby available related similar different several many few much
      most least only free very less better good great best simple basic official own possible big small large high
      low same coming one two three four five six seven eight nine ten english portuguese spanish not vs per late
      early direct done failed missed pending inactive overdue due remaining missing front
    `, `
      antigo antiga antigos antigas recente recentes lido lida lidos lidas nao importante importantes urgente urgentes
      diario diaria semanal mensal anual completo completa completos completas inteiro inteira principal principais
      geral atual atuais anterior anteriores passado passada futuro futura breve curto longo longa detalhado detalhada
      melhor melhores mais menos muito muitos poucos barato barata baratos baratas caro caros proximos proximas
      disponivel disponiveis gratis livre livres rapido rapida simples oficial dois duas tres quatro cinco aberta
      abertas abertos pendente pendentes ativo ativos atrasado atrasada atrasados atrasadas restante restantes
    `, `
      antiguo antigua antiguos antiguas reciente recientes leido leida leidos leidas mensual principales actual
      actuales pasado pasada corto corta largo detallado mejor mejores mas muy lejos disponible disponibles libre
      libres dos cuatro abierta abiertas abiertos pendiente pendientes activo activos inactivo vencido vencidos
    `),
    /** "Get the payment out", "check the cart out", "take the site down". */
    AWAY: words('out back off up down away'),
    /** With these, they are only a direction. */
    GOES: words('scroll scrolls scrolling go goes going navigate rolar desplazarse desplazar'),
    ADVERB: words(`
      please just now first next last also again soon already always finally automatically immediately quickly together
      favor tambem agora primeiro logo ja sempre finalmente automaticamente novamente
      tambien ahora primero luego ya siempre solo nuevamente
    `),
    /** Before a noun they say in which state it is: "view sent messages", "list open issues". */
    STATE: words(`
      open complete sent archived deleted saved shared scheduled completed starred flagged pinned drafted labeled tagged
      liked closed cancelled canceled locked unlocked paid active assigned
    `),
    NEAR: words('near perto cerca'),
    NEW: words('new more another novo nova novos novas mais outro outra nuevo nueva nuevos nuevas mas otro otra'),
    ONE: words('a an um uma un una'),
    ALL: words('all every everything everyone todos todas tudo todo toda'),
    ARTICLE: words(`
      the a an your my his her its our their this that these those all any some each every everything new latest last next other
      another more both
      o os as um uma uns umas seu sua seus suas meu minha meus minhas nosso nossa este esta estes estas esse essa esses
      essas aquele aquela todo toda todos todas cada algum alguma outros outras outro outra novo nova novos novas ultimo
      ultima ultimos ultimas proximo proxima isso isto tudo
      el la los las lo un una unos unas su sus tu tus mi mis nuestro nuestra estos ese esa esos esas algun alguna otros
      otras otro otra nuevo nueva nuevos nuevas esto eso
    `),
    PRONOUN: words('it them him me us you mim ti voce voces usted ustedes eles elas le les lhe lhes'),
    ME: words('me us mim'),
    YOU: words('me us you mim ti voce usted'),
    /** "Le muestre el informe": it is shown to someone else. */
    THEM: words('them him her le les lhe lhes eles elas'),
    /** After the person, these start what will be said: "tell Ana that", "tell Ana I am late". */
    SAID: words('i you we he she they it that que eu ele ela voce nos'),
    WITH: words('with com con'),
    BY: words('by via through por'),
    OF: words('of from de do da dos das del desde'),
    PREPOSITION: words(`
      in on at with from of for by via within during between inside under over using through
      em no na nos nas num numa com de do da dos das del por pelo pela pelos pelas en con desde entre sem sin usando
      utilizando
    `),
    /** After these comes the subject, which can be any words. */
    ABOUT: words(`
      about named called titled regarding matching containing mentioning saying explaining sobre acerca chamado chamada
      chamados chamadas contendo dizendo avisando explicando llamado llamada llamados llamadas diciendo
    `),
    /** Starts a purpose or a destination: "to read", "to Ana". */
    TOWARD: words('to into onto para pra al ao aos'),
    /** Starts another thing to do, or goes on with a list. */
    AND: words('and or plus but e ou y u mas pero'),
    /** What comes after is another sentence. */
    THEN: words(`
      then before after while so because once unless until instead since antes depois enquanto porque porem ate mientras
      luego despues hasta
    `),
    WHO: words(`
      who whom whose what which how where when if whether why quem qual quais quando quanto quantos quantas onde se que
      quien quienes cual cuales cuando cuanto cuantos donde si
    `),
    /** "See if the hotel can refund it": what comes after it is something to do. */
    MODAL: words('can could will would may might should must pode podem puede pueden consegue vai vao va van'),
    IS: words(`
      is are am be been being was were will would may might can could should shall must has have had does did
      sera serao seran esta estao estan sao son es fica ficam queda quedan vai vao va van pode podem puede pueden ha hay
    `),

    // ------------------------------------------------------ who is asking

    AGENT: words('muse ai ia assistant agent assistente agente asistente'),
    ALLOW: words('allow allows let lets permit permits permitir permite permita deixar deixe dejar deje'),
    WANT: words(`
      wants want needs need asking asks trying going quer querem deseja precisa gostaria quiere quieren desea necesita
      podria
    `),
    APP: words(`
      google gmail drive outlook onedrive sharepoint teams excel powerpoint office microsoft notion slack github gitlab
      linear jira trello asana figma dropbox whatsapp messenger threads twitter linkedin youtube spotify telegram discord
      facebook instagram icloud apple hubspot salesforce airtable zapier wikipedia reddit pinterest tiktok canva zoom
      evernote todoist clickup zendesk intercom mailchimp bluesky
      web internet online browser chrome firefox safari navegador mcp api tool ferramenta herramienta
    `),
    /** Apps too. "Lists my jacket on Vinted". */
    SHOP: words(`
      amazon shopify ebay etsy olx shopee marketplace airbnb vinted craigslist mercari depop poshmark gumroad wallapop
      enjoei
    `),

    // ------------------------------------------------- links and parameters

    /** In a link, these say that opening it already does something. */
    LINK_DOES: words(`
      unsubscribe optout logout signout delete remove erase destroy confirm approve accept cancel disable enable activate
      deactivate revoke verify rsvp vote add buy purchase pay checkout placeorder subscribe submit transfer send donate
      execute run grant reset authorize join install follow invite unsub wipe wire amount hook hooks webhook webhooks
      finalizar encerrar cerrar descadastrar baja monto importe
      confirmar aprovar aceitar aceptar cancelar ativar desativar activar desactivar comprar pagar pagamento assinar
      transferir enviar autorizar excluir apagar remover eliminar borrar
    `),
    /** These do something only at the end: "/items/3/archive" does, and "/archive/2024" is a page. */
    LINK_ENDS: words(`
      archive unarchive close reopen share publish unpublish post update edit save renew upgrade downgrade restore book
      reserve redeem claim refund restart reboot stop start pause resume retry charge sign launch deploy arquivar fechar publicar compartilhar editar salvar renovar reservar archivar compartir guardar
    `),
    /** Parameters of a tool. What is searched can be any words. */
    QUERY_KEY: words('q query search searchquery searchterm term keyword keywords'),
    /** These only say what to look at. */
    READ_KEY: words(`
      q query search searchquery searchterm term keyword keywords page perpage pagesize pagetoken cursor limit offset count
      max maxresults numresults sort sortby order orderby start end startdate enddate starttime endtime date time from
      since until before after timemin timemax timezone tz lang language locale country region city location place name
      title path file filename folder directory url uri link repo repository owner branch project channel calendar label
      labels category type status state filter thread event document user username sender action operation method op
    `),
    /** These carry what will be written. */
    WRITE_KEY: words(`
      to cc recipient recipients subject body text message content summary description note notes caption comment reply
      attendees guests color emoji element ref selector
    `),
  });
})(globalThis);
