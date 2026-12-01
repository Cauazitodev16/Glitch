import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    getDoc,
    setDoc,
    getDocs,
    getCountFromServer,
    query,
    orderBy,
    startAt,
    endAt,
    limit,
    onSnapshot,
    updateDoc,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

/* =========================================
   FIREBASE
========================================= */

const firebaseConfig = {
    apiKey: "AIzaSyDdGZsfDOqY7xqI_Nd4pUc52PkXH0Hjt0g",
    authDomain: "meetq-9b370.firebaseapp.com",
    projectId: "meetq-9b370",
    storageBucket: "meetq-9b370.firebasestorage.app",
    messagingSenderId: "889397323612",
    appId: "1:889397323612:web:fb375053f9cb15e7168399"
};

const app = getApps().length
    ? getApp()
    : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

/* =========================================
   ELEMENTOS DA PÁGINA
========================================= */

const $ = selector => document.querySelector(selector);

const searchInput = $("#searchInput");
const searchResults = $("#searchResults");
const themeToggle = $("#themeToggle");

const usernameElement = $("#username");
const totalUsersElement = $("#totalUsers");
const totalLobbiesElement = $("#totalLobbies");
const totalEventsElement = $("#totalEvents");
const homeEventList = $("#homeEventList");

/* =========================================
   VARIÁVEIS
========================================= */

let usuarioAtual = null;
let temporizadorBusca = null;
let ultimaBusca = 0;

let unsubscribeNotificacoes = null;
let notificacoesAtuais = [];

const bloqueioCache = new Map();

/* =========================================
   FUNÇÕES AUXILIARES
========================================= */

function nomeDoJogador(usuario = {}) {
    return (
        usuario.displayName ||
        usuario.name ||
        usuario.nome ||
        "Jogador"
    );
}

function fotoSegura(url) {
    if (typeof url !== "string" || !url.trim()) {
        return "";
    }

    try {
        const imagem = new URL(url);

        if (imagem.protocol !== "https:") {
            return "";
        }

        return imagem.href;
    } catch {
        return "";
    }
}

function escaparTexto(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, caractere => {
        const entidades = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entidades[caractere];
    });
}

function criarAvatarNeutro(bloqueado = false, nome = "Jogador") {
    let conteudo;

    if (bloqueado) {
        conteudo = `
            <circle cx="50" cy="35" r="18" fill="#fff"/>
            <path
                d="M15 91c2-22 16-34 35-34s33 12 35 34"
                fill="#fff"
            />
        `;
    } else {
        const inicial = nomeDoJogador({ name: nome })
            .trim()
            .charAt(0)
            .toLocaleUpperCase("pt-BR");

        conteudo = `
            <text
                x="50"
                y="63"
                text-anchor="middle"
                font-family="Arial,sans-serif"
                font-size="43"
                font-weight="700"
                fill="#fff"
            >${escaparTexto(inicial)}</text>
        `;
    }

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
            <rect
                width="100"
                height="100"
                rx="50"
                fill="${bloqueado ? "#292d36" : "#343944"}"
            />
            ${conteudo}
        </svg>
    `;

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function criarImagemUsuario(usuario, bloqueado = false) {
    const imagem = document.createElement("img");

    const nome = nomeDoJogador(usuario);
    const foto = fotoSegura(usuario.photoURL);

    imagem.alt = bloqueado
        ? "Usuário bloqueado"
        : `Foto de ${nome}`;

    imagem.loading = "lazy";

    if (bloqueado) {
        imagem.src = criarAvatarNeutro(true, nome);
    } else {
        imagem.src = foto || criarAvatarNeutro(false, nome);

        imagem.onerror = () => {
            imagem.onerror = null;
            imagem.src = criarAvatarNeutro(false, nome);
        };
    }

    return imagem;
}

/* =========================================
   BLOQUEIOS
========================================= */

async function usuarioBloqueado(uid) {
    if (!usuarioAtual || !uid) {
        return false;
    }

    if (bloqueioCache.has(uid)) {
        return bloqueioCache.get(uid);
    }

    try {
        const referencia = doc(
            db,
            "users",
            usuarioAtual.uid,
            "blocked",
            uid
        );

        const resultado = await getDoc(referencia);
        const bloqueado = resultado.exists();

        bloqueioCache.set(uid, bloqueado);

        return bloqueado;

    } catch (error) {
        console.error("Erro ao verificar bloqueio:", error);
        return null;
    }
}

/* =========================================
   AUTENTICAÇÃO
========================================= */

onAuthStateChanged(auth, async user => {
    if (!user) {
        usuarioAtual = null;

        if (unsubscribeNotificacoes) {
            unsubscribeNotificacoes();
            unsubscribeNotificacoes = null;
        }

        window.location.replace("index.html");
        return;
    }

    usuarioAtual = user;

    iniciarNotificacoes(user);

    try {
        await carregarPerfilUsuario(user);
    } catch (error) {
        console.error("Erro ao carregar perfil:", error);
    }

    carregarEstatisticas();
    carregarEventosHome();
});

async function carregarPerfilUsuario(user) {
    const referencia = doc(db, "users", user.uid);
    const resultado = await getDoc(referencia);

    if (!resultado.exists()) {
        console.error("Perfil do usuário não encontrado.");
        return;
    }

    const dados = resultado.data();

    if (usernameElement) {
        usernameElement.textContent = nomeDoJogador(dados);
    }

    const perfilPublico = {
        uid: user.uid,

        name: dados.name || "Jogador",

        nameLower: (dados.name || "Jogador")
            .toLocaleLowerCase("pt-BR"),

        bio: dados.bio || "",
        about: dados.about || "",

        photoURL: fotoSegura(dados.photoURL),
        coverURL: fotoSegura(dados.coverURL),

        status: dados.status || "offline",
        platform: dados.platform || "",

        favoriteGames: Array.isArray(dados.favoriteGames)
            ? dados.favoriteGames
            : [],

        badges: Array.isArray(dados.badges)
            ? dados.badges
            : [],

        posts: Array.isArray(dados.posts)
            ? dados.posts
            : [],

        postsCount: Number(dados.postsCount) || 0,
        friendsCount: Number(dados.friendsCount) || 0,
        eventsCount: Number(dados.eventsCount) || 0,

        updatedAt: new Date().toISOString()
    };

    await setDoc(
        doc(db, "publicUsers", user.uid),
        perfilPublico,
        { merge: true }
    );
}

/* =========================================
   ESTATÍSTICAS
========================================= */

async function carregarEstatisticas() {
    await Promise.all([
        carregarContagem("publicUsers", totalUsersElement),
        carregarContagem("lobbies", totalLobbiesElement),
        carregarContagem("events", totalEventsElement)
    ]);
}

async function carregarContagem(nomeColecao, elemento) {
    if (!elemento) return;

    try {
        const resultado = await getCountFromServer(
            collection(db, nomeColecao)
        );

        elemento.textContent = resultado.data().count;

    } catch (error) {
        console.error(
            `Erro ao contar documentos de ${nomeColecao}:`,
            error
        );

        elemento.textContent = "—";
    }
}

/* =========================================
   NOTIFICAÇÕES
========================================= */

const notificationPanel = $("#notificationPanel");
const notificationList = $("#notificationList");
const markAllNotifications = $("#markAllNotifications");

const notificationTriggers = document.querySelectorAll(
    ".notification-trigger"
);

function atualizarContadorNotificacoes() {
    const quantidade = notificacoesAtuais.filter(
        notificacao => !notificacao.read
    ).length;

    document.querySelectorAll(".notification-count").forEach(badge => {
        if (quantidade > 0) {
            badge.textContent = quantidade > 99 ? "99+" : quantidade;
            badge.classList.add("visible");
        } else {
            badge.textContent = "";
            badge.classList.remove("visible");
        }
    });
}

function iconeNotificacao(tipo) {
    const icones = {
        message: "💬",
        friend: "👤",
        follow: "👥",
        call: "📞",
        game: "🎮"
    };

    return icones[tipo] || "🔔";
}

function formatarDataNotificacao(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") {
        return "Agora";
    }

    const data = timestamp.toDate();

    return data.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function mostrarEstadoNotificacoes(texto, icone = "🔔") {
    if (!notificationList) return;

    notificationList.replaceChildren();

    const estado = document.createElement("div");
    estado.className = "notification-empty";

    const emoji = document.createElement("span");
    emoji.textContent = icone;

    const mensagem = document.createElement("p");
    mensagem.textContent = texto;

    estado.append(emoji, mensagem);
    notificationList.appendChild(estado);
}

function renderizarNotificacoes() {
    if (!notificationList) return;

    notificationList.replaceChildren();

    atualizarContadorNotificacoes();

    if (notificacoesAtuais.length === 0) {
        mostrarEstadoNotificacoes(
            "Você ainda não recebeu notificações."
        );
        return;
    }

    notificacoesAtuais.forEach(notificacao => {
        const item = document.createElement("article");

        item.className = "notification-item";

        if (!notificacao.read) {
            item.classList.add("unread");
        }

        const icone = document.createElement("div");
        icone.className = "notification-icon";
        icone.textContent = iconeNotificacao(notificacao.type);

        const conteudo = document.createElement("div");
        conteudo.className = "notification-content";

        const titulo = document.createElement("strong");
        titulo.textContent = notificacao.title || "Notificação";

        const corpo = document.createElement("p");
        corpo.textContent = notificacao.body || "";

        const data = document.createElement("time");
        data.textContent = formatarDataNotificacao(
            notificacao.createdAt
        );

        conteudo.append(titulo, corpo, data);
        item.append(icone, conteudo);

        if (!notificacao.read) {
            const ponto = document.createElement("span");
            ponto.className = "notification-dot";
            item.appendChild(ponto);
        }

        item.addEventListener("click", async () => {
            await abrirNotificacao(notificacao);
        });

        notificationList.appendChild(item);
    });
}

async function abrirNotificacao(notificacao) {
    if (!usuarioAtual) return;

    try {
        if (!notificacao.read) {
            const referencia = doc(
                db,
                "notifications",
                usuarioAtual.uid,
                "items",
                notificacao.id
            );

            await updateDoc(referencia, {
                read: true
            });
        }

        if (notificacao.conversationId) {
            window.location.href =
                `mensagens.html?conversation=${encodeURIComponent(
                    notificacao.conversationId
                )}`;
            return;
        }

        if (notificacao.eventId) {
            window.location.href =
                `eventos.html?event=${encodeURIComponent(notificacao.eventId)}`;
            return;
        }

    } catch (error) {
        console.error("Erro ao abrir notificação:", error);
    }
}

function iniciarNotificacoes(user) {
    if (unsubscribeNotificacoes) {
        unsubscribeNotificacoes();
    }

    mostrarEstadoNotificacoes("Carregando notificações...");

    const referencia = collection(
        db,
        "notifications",
        user.uid,
        "items"
    );

    const consulta = query(
        referencia,
        orderBy("createdAt", "desc"),
        limit(30)
    );

    unsubscribeNotificacoes = onSnapshot(
        consulta,

        snapshot => {
            notificacoesAtuais = snapshot.docs.map(documento => ({
                id: documento.id,
                ...documento.data()
            }));

            renderizarNotificacoes();
        },

        error => {
            console.error(
                "Erro ao carregar notificações:",
                error
            );

            mostrarEstadoNotificacoes(
                "Não foi possível carregar as notificações."
            );
        }
    );
}

/* =========================================
   ABRIR E FECHAR MINI ABA
========================================= */

function fecharPainelNotificacoes() {
    if (!notificationPanel) return;

    notificationPanel.classList.remove("visible");
    notificationPanel.setAttribute("aria-hidden", "true");

    notificationTriggers.forEach(botao => {
        botao.setAttribute("aria-expanded", "false");
    });
}

function alternarPainelNotificacoes() {
    if (!notificationPanel) return;

    const aberto = notificationPanel.classList.contains("visible");

    if (aberto) {
        fecharPainelNotificacoes();
        return;
    }

    notificationPanel.classList.add("visible");
    notificationPanel.setAttribute("aria-hidden", "false");

    notificationTriggers.forEach(botao => {
        botao.setAttribute("aria-expanded", "true");
    });
}

notificationTriggers.forEach(botao => {
    botao.addEventListener("click", event => {
        event.stopPropagation();
        alternarPainelNotificacoes();
    });
});

document.addEventListener("click", event => {
    if (!event.target.closest("#notificationPanel") &&
        !event.target.closest(".notification-trigger")) {
        fecharPainelNotificacoes();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        fecharPainelNotificacoes();
    }
});

// Permite que outras páginas abram diretamente o painel de notificações.
if (window.location.hash === "#abrir-notificacoes") {
    alternarPainelNotificacoes();
}

/* =========================================
   MARCAR TODAS COMO LIDAS
========================================= */

if (markAllNotifications) {
    markAllNotifications.addEventListener("click", async () => {
        if (!usuarioAtual) return;

        const naoLidas = notificacoesAtuais.filter(
            notificacao => !notificacao.read
        );

        if (naoLidas.length === 0) return;

        markAllNotifications.disabled = true;

        try {
            const lote = writeBatch(db);

            naoLidas.forEach(notificacao => {
                const referencia = doc(
                    db,
                    "notifications",
                    usuarioAtual.uid,
                    "items",
                    notificacao.id
                );

                lote.update(referencia, {
                    read: true
                });
            });

            await lote.commit();

        } catch (error) {
            console.error(
                "Erro ao marcar notificações como lidas:",
                error
            );
        } finally {
            markAllNotifications.disabled = false;
        }
    });
}

/* =========================================
   MENSAGENS DA BUSCA
========================================= */

function mostrarMensagemBusca(texto) {
    if (!searchResults) return;

    const mensagem = document.createElement("div");

    mensagem.className = "search-message";
    mensagem.textContent = texto;

    searchResults.replaceChildren(mensagem);
    searchResults.classList.add("visible");
}

/* =========================================
   RESULTADOS DA BUSCA
========================================= */

async function criarResultado(usuario) {
    const bloqueado = await usuarioBloqueado(usuario.uid);

    if (bloqueado === null) {
        return null;
    }

    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "search-result";
    botao.setAttribute("role", "option");

    botao.appendChild(
        criarImagemUsuario(usuario, bloqueado)
    );

    const informacoes = document.createElement("div");
    informacoes.className = "search-result-info";

    const nome = document.createElement("strong");
    nome.textContent = bloqueado
        ? "Usuário bloqueado"
        : nomeDoJogador(usuario);

    const bio = document.createElement("small");

    bio.textContent = bloqueado
        ? "Você bloqueou este jogador"
        : (usuario.bio || "Sem biografia");

    informacoes.append(nome, bio);
    botao.appendChild(informacoes);

    if (!bloqueado) {
        botao.addEventListener("click", () => {
            window.location.href =
                `perfil-publico.html?uid=${encodeURIComponent(usuario.uid)}`;
        });
    } else {
        botao.disabled = true;
        botao.setAttribute("aria-disabled", "true");
    }

    return botao;
}

/* =========================================
   PESQUISAR JOGADORES
========================================= */

async function pesquisarJogadores(termo) {
    const numeroBusca = ++ultimaBusca;

    if (!searchResults) return;

    if (termo.length < 2) {
        searchResults.classList.remove("visible");
        searchResults.replaceChildren();
        return;
    }

    mostrarMensagemBusca("Pesquisando jogadores...");

    try {
        const termoNormalizado = termo.toLocaleLowerCase("pt-BR");

        const consulta = query(
            collection(db, "publicUsers"),
            orderBy("nameLower"),
            startAt(termoNormalizado),
            endAt(termoNormalizado + "\uf8ff"),
            limit(8)
        );

        const resultado = await getDocs(consulta);

        if (numeroBusca !== ultimaBusca) {
            return;
        }

        if (resultado.empty) {
            mostrarMensagemBusca("Nenhum jogador encontrado.");
            return;
        }

        const jogadores = resultado.docs
            .map(documento => ({
                ...documento.data(),
                uid: documento.id
            }))
            .filter(usuario => usuario.uid !== usuarioAtual?.uid);

        if (!jogadores.length) {
            mostrarMensagemBusca("Nenhum jogador encontrado.");
            return;
        }

        const resultados = await Promise.all(
            jogadores.map(usuario => criarResultado(usuario))
        );

        if (numeroBusca !== ultimaBusca) {
            return;
        }

        const resultadosValidos = resultados.filter(Boolean);

        if (!resultadosValidos.length) {
            mostrarMensagemBusca(
                "Não foi possível verificar os jogadores encontrados."
            );
            return;
        }

        searchResults.replaceChildren();

        resultadosValidos.forEach(resultado => {
            searchResults.appendChild(resultado);
        });

        searchResults.classList.add("visible");

    } catch (error) {
        console.error("Erro na busca de jogadores:", error);

        if (numeroBusca === ultimaBusca) {
            mostrarMensagemBusca(
                "Não foi possível pesquisar. Verifique sua conexão e as regras do Firestore."
            );
        }
    }
}

/* =========================================
   EVENTOS DA BUSCA
========================================= */

if (searchInput && searchResults) {
    searchInput.addEventListener("input", () => {
        clearTimeout(temporizadorBusca);

        const termo = searchInput.value.trim();

        temporizadorBusca = setTimeout(() => {
            pesquisarJogadores(termo);
        }, 350);
    });

    searchInput.addEventListener("focus", () => {
        const termo = searchInput.value.trim();

        if (termo.length >= 2) {
            pesquisarJogadores(termo);
        }
    });

    document.addEventListener("click", event => {
        if (!event.target.closest(".search-wrap")) {
            searchResults.classList.remove("visible");
        }
    });

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            searchResults.classList.remove("visible");
            searchInput.blur();
        }
    });
}

/* =========================================
   TEMA CLARO E ESCURO
========================================= */

function atualizarBotaoTema() {
    if (!themeToggle) return;

    const claro = document.body.classList.contains("light-mode");

    themeToggle.textContent = claro
        ? "🌙 Modo escuro"
        : "☀️ Modo claro";
}

function carregarTemaSalvo() {
    try {
        const temaSalvo = localStorage.getItem("tema");

        if (temaSalvo === "claro") {
            document.body.classList.add("light-mode");
        }
    } catch (error) {
        console.warn(
            "Não foi possível recuperar o tema salvo:",
            error
        );
    }

    atualizarBotaoTema();
}

function alternarTema() {
    document.body.classList.toggle("light-mode");

    const temaAtual = document.body.classList.contains("light-mode")
        ? "claro"
        : "escuro";

    try {
        localStorage.setItem("tema", temaAtual);
    } catch (error) {
        console.warn(
            "Não foi possível salvar a preferência de tema:",
            error
        );
    }

    atualizarBotaoTema();
}

carregarTemaSalvo();

if (themeToggle) {
    themeToggle.addEventListener("click", alternarTema);
}

/* =========================================
   EVENTOS EM DESTAQUE NA HOME
========================================= */

const nomesJogosHome = {
    valorant: "Valorant",
    cs2: "Counter-Strike 2",
    "rocket-league": "Rocket League",
    minecraft: "Minecraft",
    outro: "Outro jogo"
};

const nomesCategoriasHome = {
    tournament: "Campeonato",
    meetup: "Encontro de jogadores",
    community: "Atividade comunitária",
    other: "Outro"
};

function numeroDataEventoHome(data) {
    if (!data) return 0;

    if (typeof data.toMillis === "function") {
        return data.toMillis();
    }

    if (typeof data.seconds === "number") {
        return data.seconds * 1000;
    }

    return 0;
}

function dataEventoHome(data) {
    const numero = numeroDataEventoHome(data);

    if (!numero) return "Data a confirmar";

    return new Date(numero).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function mostrarEstadoEventosHome(mensagem) {
    if (!homeEventList) return;

    const estado = document.createElement("div");
    estado.className = "events-home-message";
    estado.textContent = mensagem;
    homeEventList.replaceChildren(estado);
}

function criarCardEventoHome(evento) {
    const card = document.createElement("a");

    card.className = "home-event-card";
    card.href = `eventos.html?event=${encodeURIComponent(evento.id)}`;

    card.setAttribute(
        "aria-label",
        `Ver evento ${evento.title || "sem nome"}`
    );

    const topo = document.createElement("div");
    topo.className = "home-event-top";

    const jogo = document.createElement("span");
    jogo.className = "home-event-game";
    jogo.textContent = nomesJogosHome[evento.game] || "Outro jogo";

    const categoria = document.createElement("span");
    categoria.className = "home-event-category";
    categoria.textContent =
        nomesCategoriasHome[evento.category] || "Outro";

    topo.append(jogo, categoria);

    const titulo = document.createElement("h3");
    titulo.textContent = evento.title || "Evento sem título";

    const descricao = document.createElement("p");
    descricao.className = "home-event-description";
    descricao.textContent = evento.description || "Sem descrição.";

    const rodape = document.createElement("div");
    rodape.className = "home-event-footer";

    const data = document.createElement("span");
    data.className = "home-event-date";
    data.textContent = `◷ ${dataEventoHome(evento.eventDate)}`;

    const acao = document.createElement("span");
    acao.className = "home-event-action";
    acao.textContent = "Ver evento →";

    rodape.append(data, acao);
    card.append(topo, titulo, descricao, rodape);

    return card;
}

async function carregarEventosHome() {
    if (!homeEventList) return;

    mostrarEstadoEventosHome("Carregando eventos...");

    try {
        const consulta = query(
            collection(db, "events"),
            orderBy("eventDate", "asc"),
            limit(30)
        );

        const resultado = await getDocs(consulta);
        const agora = Date.now();

        const eventosFuturos = resultado.docs
            .map(documento => ({
                id: documento.id,
                ...documento.data()
            }))
            .filter(evento => {
                const data = numeroDataEventoHome(evento.eventDate);

                return evento.status !== "cancelled" && data > agora;
            })
            .slice(0, 4);

        if (!eventosFuturos.length) {
            mostrarEstadoEventosHome(
                "Ainda não há eventos futuros publicados. " +
                "Que tal criar o primeiro? Acesse a página de eventos."
            );
            return;
        }

        homeEventList.replaceChildren();

        eventosFuturos.forEach(evento => {
            homeEventList.appendChild(criarCardEventoHome(evento));
        });

    } catch (error) {
        console.error("Erro ao carregar eventos da Home:", error);

        mostrarEstadoEventosHome(
            "Não foi possível carregar os eventos agora. " +
            "Acesse a página de eventos para tentar novamente."
        );
    }
}