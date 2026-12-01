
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
    getDocs,
    addDoc,
    runTransaction,
    Timestamp,
    serverTimestamp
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
   ELEMENTOS
========================================= */

const $ = id => document.getElementById(id);

const eventGrid = $("eventGrid");
const eventCount = $("eventCount");
const emptyState = $("emptyState");

const eventSearch = $("eventSearch");
const gameFilter = $("gameFilter");
const categoryFilter = $("categoryFilter");
const eventStatusFilter = $("eventStatusFilter");

const createModal = $("createModal");
const createEventForm = $("createEventForm");
const createEventMessage = $("createEventMessage");
const createEventSubmit = $("createEventSubmit");

const toast = $("toast");

/* =========================================
   ESTADO
========================================= */

let usuarioAtual = null;
let perfilAtual = {};
let todosEventos = [];
let carregando = false;
let toastTimer = null;
let resolucaoConfirmacao = null;

const jogos = {
    valorant: "Valorant",
    cs2: "Counter-Strike 2",
    "rocket-league": "Rocket League",
    minecraft: "Minecraft",
    outro: "Outro"
};

const categorias = {
    tournament: "Campeonato",
    meetup: "Encontro de jogadores",
    community: "Atividade comunitária",
    other: "Outro"
};

/* =========================================
   FUNÇÕES AUXILIARES
========================================= */

function escapar(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, caractere => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caractere]);
}

function nomeUsuario() {
    return perfilAtual.name ||
        usuarioAtual?.displayName ||
        "Jogador";
}

function fotoUsuario() {
    const url = perfilAtual.photoURL || "";

    if (typeof url !== "string") return "";

    try {
        const imagem = new URL(url);

        return imagem.protocol === "https:"
            ? imagem.href
            : "";

    } catch {
        return "";
    }
}

function mostrarToast(mensagem) {
    if (!toast) return;

    toast.textContent = mensagem;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

function dataParaNumero(data) {
    if (!data) return 0;

    if (typeof data.toMillis === "function") {
        return data.toMillis();
    }

    if (typeof data.seconds === "number") {
        return data.seconds * 1000;
    }

    return 0;
}

function nomeDoJogo(id) {
    return jogos[id] || "Outro jogo";
}

function nomeDaCategoria(id) {
    return categorias[id] || "Outro";
}

function participantesDoEvento(evento) {
    return Array.isArray(evento.participants)
        ? evento.participants
        : [];
}

function usuarioInscrito(evento) {
    return participantesDoEvento(evento).some(
        participante => participante.uid === usuarioAtual?.uid
    );
}

function usuarioCriou(evento) {
    return evento.ownerUid === usuarioAtual?.uid;
}

function eventoCancelado(evento) {
    return evento.status === "cancelled";
}

function eventoPassou(evento) {
    return dataParaNumero(evento.eventDate) <= Date.now();
}

function dataFormatada(data) {
    const numero = dataParaNumero(data);

    if (!numero) return "Data não informada";

    return new Date(numero).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function dataLocalParaInput() {
    const agora = new Date();
    const deslocamento = agora.getTimezoneOffset() * 60000;

    return new Date(agora.getTime() - deslocamento)
        .toISOString()
        .slice(0, 16);
}

/* =========================================
   CONFIRMAÇÃO PERSONALIZADA DO GLITCH
========================================= */

function prepararModalConfirmacao() {
    if ($("glitchConfirmModal")) return;

    const estilo = document.createElement("style");

    estilo.id = "glitchConfirmStyles";

    estilo.textContent = `
        .glitch-confirm-overlay {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(5, 5, 12, 0.78);
            backdrop-filter: blur(7px);
            opacity: 0;
            visibility: hidden;
            transition: opacity .2s ease, visibility .2s ease;
        }

        .glitch-confirm-overlay.active {
            opacity: 1;
            visibility: visible;
        }

        .glitch-confirm-box {
            width: 100%;
            max-width: 420px;
            padding: 28px;
            border: 1px solid rgba(155, 92, 255, .35);
            border-radius: 18px;
            background: #17151f;
            box-shadow: 0 20px 70px rgba(0, 0, 0, .5);
            transform: translateY(12px) scale(.98);
            transition: transform .2s ease;
        }

        .glitch-confirm-overlay.active .glitch-confirm-box {
            transform: translateY(0) scale(1);
        }

        .glitch-confirm-icon {
            width: 48px;
            height: 48px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 18px;
            border-radius: 14px;
            background: rgba(155, 92, 255, .14);
            color: #b98aff;
            font-size: 23px;
        }

        .glitch-confirm-box h3 {
            margin: 0 0 10px;
            color: #fff;
            font-size: 21px;
            font-weight: 700;
        }

        .glitch-confirm-box p {
            margin: 0;
            color: #aaa5b8;
            font-size: 14px;
            line-height: 1.6;
        }

        .glitch-confirm-actions {
            display: flex;
            gap: 12px;
            margin-top: 26px;
        }

        .glitch-confirm-actions button {
            flex: 1;
            min-height: 43px;
            padding: 10px 14px;
            border: 0;
            border-radius: 9px;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
            transition: .2s ease;
        }

        .glitch-confirm-back {
            background: #292633;
            color: #ddd8e8;
        }

        .glitch-confirm-back:hover {
            background: #383344;
        }

        .glitch-confirm-danger {
            background: #8b45e8;
            color: white;
        }

        .glitch-confirm-danger:hover {
            background: #a15bff;
            transform: translateY(-1px);
        }

        @media (max-width: 480px) {
            .glitch-confirm-box {
                padding: 23px;
            }

            .glitch-confirm-actions {
                flex-direction: column-reverse;
            }
        }
    `;

    document.head.appendChild(estilo);

    const modal = document.createElement("div");

    modal.id = "glitchConfirmModal";
    modal.className = "glitch-confirm-overlay";

    modal.innerHTML = `
        <div
            class="glitch-confirm-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="glitchConfirmTitle"
            aria-describedby="glitchConfirmDescription"
        >
            <div class="glitch-confirm-icon" id="glitchConfirmIcon">
                !
            </div>

            <h3 id="glitchConfirmTitle">Confirmar ação</h3>

            <p id="glitchConfirmDescription">
                Deseja continuar?
            </p>

            <div class="glitch-confirm-actions">
                <button
                    type="button"
                    class="glitch-confirm-back"
                    id="glitchConfirmBack"
                >
                    Voltar
                </button>

                <button
                    type="button"
                    class="glitch-confirm-danger"
                    id="glitchConfirmAccept"
                >
                    Confirmar
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    $("glitchConfirmBack").addEventListener("click", () => {
        finalizarConfirmacao(false);
    });

    $("glitchConfirmAccept").addEventListener("click", () => {
        finalizarConfirmacao(true);
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            finalizarConfirmacao(false);
        }
    });
}

function finalizarConfirmacao(resultado) {
    const modal = $("glitchConfirmModal");

    if (!modal || !resolucaoConfirmacao) return;

    modal.classList.remove("active");

    const resolver = resolucaoConfirmacao;
    resolucaoConfirmacao = null;

    resolver(resultado);
}

function confirmarAcao(tipo) {
    prepararModalConfirmacao();

    const modal = $("glitchConfirmModal");

    const configuracoes = {
        cancel: {
            titulo: "Cancelar evento?",
            descricao: "Tem certeza de que deseja cancelar este evento? Os participantes serão avisados de que ele foi cancelado.",
            botao: "Sim, cancelar evento",
            icone: "⚠"
        },

        unregister: {
            titulo: "Cancelar inscrição?",
            descricao: "Você deixará de participar deste evento. Deseja continuar?",
            botao: "Sim, cancelar inscrição",
            icone: "↩"
        }
    };

    const config = configuracoes[tipo];

    if (!config) return Promise.resolve(false);

    $("glitchConfirmTitle").textContent = config.titulo;
    $("glitchConfirmDescription").textContent = config.descricao;
    $("glitchConfirmAccept").textContent = config.botao;
    $("glitchConfirmIcon").textContent = config.icone;

    modal.classList.add("active");

    $("glitchConfirmBack").focus();

    return new Promise(resolve => {
        resolucaoConfirmacao = resolve;
    });
}

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && resolucaoConfirmacao) {
        finalizarConfirmacao(false);
    }
});

/* =========================================
   AUTENTICAÇÃO
========================================= */

onAuthStateChanged(auth, async user => {
    if (!user) {
        usuarioAtual = null;
        window.location.replace("index.html");
        return;
    }

    usuarioAtual = user;

    try {
        const perfilRef = doc(db, "users", user.uid);
        const perfilSnap = await getDoc(perfilRef);

        perfilAtual = perfilSnap.exists()
            ? perfilSnap.data()
            : {};

        prepararModalConfirmacao();

        await carregarEventos();

    } catch (error) {
        console.error("Erro ao iniciar Eventos:", error);

        mostrarErroCarregamento(
            "Não foi possível carregar os dados. Verifique sua conexão."
        );
    }
});

/* =========================================
   MODAL DE CRIAÇÃO
========================================= */

function abrirModal() {
    if (!createModal) return;

    createModal.hidden = false;

    if (createEventMessage) {
        createEventMessage.textContent = "";
    }

    const campoData = $("eventDate");

    if (campoData) {
        campoData.min = dataLocalParaInput();
    }
}

function fecharModal() {
    if (!createModal) return;

    createModal.hidden = true;
    createEventForm?.reset();

    if (createEventMessage) {
        createEventMessage.textContent = "";
    }
}

$("openCreateModal")?.addEventListener("click", abrirModal);
$("emptyCreateButton")?.addEventListener("click", abrirModal);
$("closeCreateModal")?.addEventListener("click", fecharModal);

createModal?.addEventListener("click", event => {
    if (event.target === createModal) {
        fecharModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && createModal && !createModal.hidden) {
        fecharModal();
    }
});

/* =========================================
   CRIAR EVENTO
========================================= */

createEventForm?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!usuarioAtual) {
        mostrarToast("Você precisa estar conectado para criar um evento.");
        return;
    }

    const titulo = $("eventTitle").value.trim();
    const jogo = $("eventGame").value;
    const categoria = $("eventCategory").value;
    const descricao = $("eventDescription").value.trim();
    const dataInformada = $("eventDate").value;

    if (titulo.length < 3 || titulo.length > 60) {
        createEventMessage.textContent =
            "O nome deve ter entre 3 e 60 caracteres.";
        return;
    }

    if (!jogos[jogo]) {
        createEventMessage.textContent =
            "Selecione um jogo válido.";
        return;
    }

    if (!categorias[categoria]) {
        createEventMessage.textContent =
            "Selecione uma categoria válida.";
        return;
    }

    if (descricao.length < 5 || descricao.length > 500) {
        createEventMessage.textContent =
            "A descrição deve ter entre 5 e 500 caracteres.";
        return;
    }

    if (!dataInformada) {
        createEventMessage.textContent =
            "Informe a data e o horário do evento.";
        return;
    }

    const dataEvento = new Date(dataInformada);

    if (
        Number.isNaN(dataEvento.getTime()) ||
        dataEvento.getTime() <= Date.now()
    ) {
        createEventMessage.textContent =
            "Escolha uma data e horário no futuro.";
        return;
    }

    createEventSubmit.disabled = true;
    createEventSubmit.textContent = "Publicando...";
    createEventMessage.textContent = "";

    try {
        await addDoc(collection(db, "events"), {
            title: titulo,
            game: jogo,
            category: categoria,
            description: descricao,
            eventDate: Timestamp.fromDate(dataEvento),

            ownerUid: usuarioAtual.uid,
            ownerName: nomeUsuario(),
            ownerPhoto: fotoUsuario(),

            participants: [
                {
                    uid: usuarioAtual.uid,
                    name: nomeUsuario(),
                    photoURL: fotoUsuario()
                }
            ],

            status: "open",
            createdAt: serverTimestamp()
        });

        fecharModal();

        mostrarToast("Evento publicado com sucesso!");

        await carregarEventos();

    } catch (error) {
        console.error("Erro ao criar evento:", error);

        createEventMessage.textContent =
            "Não foi possível publicar. Verifique as regras do Firestore.";

    } finally {
        createEventSubmit.disabled = false;
        createEventSubmit.textContent = "Publicar evento";
    }
});

/* =========================================
   CARREGAR EVENTOS
========================================= */

async function carregarEventos() {
    if (carregando) return;

    carregando = true;

    if (eventGrid) {
        eventGrid.hidden = false;

        eventGrid.innerHTML = `
            <div class="loading-state">
                Carregando eventos...
            </div>
        `;
    }

    try {
        const resultado = await getDocs(
            collection(db, "events")
        );

        todosEventos = resultado.docs.map(documento => ({
            id: documento.id,
            ...documento.data()
        }));

        todosEventos.sort((a, b) => {
            return dataParaNumero(a.eventDate) -
                dataParaNumero(b.eventDate);
        });

        aplicarFiltros();

    } catch (error) {
        console.error("Erro ao buscar eventos:", error);

        mostrarErroCarregamento(
            "Não foi possível carregar os eventos. Confira as regras do Firestore."
        );

    } finally {
        carregando = false;
    }
}

function mostrarErroCarregamento(mensagem) {
    if (eventGrid) {
        eventGrid.hidden = false;

        eventGrid.innerHTML = `
            <div class="loading-state">
                ${escapar(mensagem)}
            </div>
        `;
    }

    if (eventCount) {
        eventCount.textContent = "Erro ao carregar eventos";
    }

    if (emptyState) {
        emptyState.hidden = true;
    }
}

/* =========================================
   FILTROS
========================================= */

function aplicarFiltros() {
    const termo = (eventSearch?.value || "")
        .trim()
        .toLocaleLowerCase("pt-BR");

    const jogo = gameFilter?.value || "all";
    const categoria = categoryFilter?.value || "all";
    const status = eventStatusFilter?.value || "all";

    const filtrados = todosEventos.filter(evento => {
        const titulo = String(evento.title || "")
            .toLocaleLowerCase("pt-BR");

        const descricao = String(evento.description || "")
            .toLocaleLowerCase("pt-BR");

        const nomeJogoFiltro = nomeDoJogo(evento.game)
            .toLocaleLowerCase("pt-BR");

        const nomeCriador = String(evento.ownerName || "")
            .toLocaleLowerCase("pt-BR");

        const correspondeTexto =
            titulo.includes(termo) ||
            descricao.includes(termo) ||
            nomeJogoFiltro.includes(termo) ||
            nomeCriador.includes(termo);

        const correspondeJogo =
            jogo === "all" || evento.game === jogo;

        const correspondeCategoria =
            categoria === "all" || evento.category === categoria;

        const inscrito = usuarioInscrito(evento);
        const criador = usuarioCriou(evento);

        const correspondeStatus =
            status === "all" ||
            (status === "open" &&
                !eventoCancelado(evento) &&
                !eventoPassou(evento)) ||
            (status === "mine" && criador) ||
            (status === "registered" && inscrito);

        return correspondeTexto &&
            correspondeJogo &&
            correspondeCategoria &&
            correspondeStatus;
    });

    renderizarEventos(filtrados);
}

eventSearch?.addEventListener("input", aplicarFiltros);
gameFilter?.addEventListener("change", aplicarFiltros);
categoryFilter?.addEventListener("change", aplicarFiltros);
eventStatusFilter?.addEventListener("change", aplicarFiltros);

$("refreshEvents")?.addEventListener("click", carregarEventos);

/* =========================================
   RENDERIZAR EVENTOS
========================================= */

function renderizarEventos(eventos) {
    if (!eventGrid) return;

    eventGrid.replaceChildren();

    if (eventCount) {
        eventCount.textContent =
            `${eventos.length} ${eventos.length === 1
                ? "evento encontrado"
                : "eventos encontrados"}`;
    }

    if (emptyState) {
        emptyState.hidden = eventos.length !== 0;
    }

    if (!eventos.length) {
        eventGrid.hidden = true;
        return;
    }

    eventGrid.hidden = false;

    eventos.forEach(evento => {
        eventGrid.appendChild(criarCardEvento(evento));
    });
}

function criarCardEvento(evento) {
    const card = document.createElement("article");
    card.className = "event-card";

    const participantes = participantesDoEvento(evento);
    const inscrito = usuarioInscrito(evento);
    const criador = usuarioCriou(evento);
    const cancelado = eventoCancelado(evento);
    const passou = eventoPassou(evento);

    const titulo = escapar(evento.title || "Evento sem nome");
    const descricao = escapar(
        evento.description || "Sem descrição."
    );

    const jogo = escapar(nomeDoJogo(evento.game));
    const categoria = escapar(nomeDaCategoria(evento.category));
    const dono = escapar(evento.ownerName || "Jogador");

    let statusTexto = "INSCRIÇÕES ABERTAS";
    let statusClasse = "open";

    if (cancelado) {
        statusTexto = "CANCELADO";
        statusClasse = "cancelled";
    } else if (passou) {
        statusTexto = "EVENTO ENCERRADO";
        statusClasse = "finished";
    }

    let botaoHTML = "";

    if (cancelado) {
        botaoHTML = `
            <button class="event-button" disabled>
                Evento cancelado
            </button>
        `;
    } else if (passou) {
        botaoHTML = `
            <button class="event-button" disabled>
                Evento encerrado
            </button>
        `;
    } else if (criador) {
        botaoHTML = `
            <button
                class="event-button cancel-event-button"
                data-action="cancel"
                data-id="${escapar(evento.id)}"
            >
                Cancelar evento
            </button>
        `;
    } else if (inscrito) {
        botaoHTML = `
            <button
                class="event-button registered-button"
                data-action="unregister"
                data-id="${escapar(evento.id)}"
            >
                Cancelar inscrição
            </button>
        `;
    } else {
        botaoHTML = `
            <button
                class="event-button"
                data-action="register"
                data-id="${escapar(evento.id)}"
            >
                Inscrever-se
            </button>
        `;
    }

    let avatarHTML = escapar(dono.charAt(0).toUpperCase());

    const fotoDono = evento.ownerPhoto || "";

    if (fotoDono) {
        try {
            const url = new URL(fotoDono);

            if (url.protocol === "https:") {
                avatarHTML = `<img src="${escapar(url.href)}" alt="">`;
            }
        } catch {
            // Mantém a inicial do criador.
        }
    }

    card.innerHTML = `
        <div class="event-card-top">
            <span class="game-tag">🎮 ${jogo}</span>

            <span class="event-status-tag ${statusClasse}">
                ${statusTexto}
            </span>
        </div>

        <div class="event-category">
            ${categoria}
        </div>

        <h3>${titulo}</h3>

        <p class="event-description">
            ${descricao}
        </p>

        <div class="event-date">
            <span>📅</span>
            <div>
                <small>Data e horário</small>
                <strong>${escapar(dataFormatada(evento.eventDate))}</strong>
            </div>
        </div>

        <div class="event-owner">
            <div class="owner-avatar">${avatarHTML}</div>

            <div class="owner-info">
                <strong>${dono}</strong>
                <small>Organizador</small>
            </div>
        </div>

        <div class="event-card-bottom">
            <span class="event-participants">
                ♟ ${participantes.length} inscritos
            </span>

            ${botaoHTML}
        </div>
    `;

    return card;
}

/* =========================================
   INSCRIÇÃO E CANCELAMENTO
========================================= */

eventGrid?.addEventListener("click", async event => {
    const botao = event.target.closest("[data-action]");

    if (!botao) return;

    const acao = botao.dataset.action;
    const eventoId = botao.dataset.id;

    if (!eventoId || !usuarioAtual) return;

    if (acao === "cancel" || acao === "unregister") {
        const confirmado = await confirmarAcao(acao);

        if (!confirmado) return;
    }

    botao.disabled = true;
    botao.textContent = "Aguarde...";

    try {
        const eventoRef = doc(db, "events", eventoId);

        await runTransaction(db, async transaction => {
            const eventoSnap = await transaction.get(eventoRef);

            if (!eventoSnap.exists()) {
                throw new Error("EVENT_NOT_FOUND");
            }

            const dados = eventoSnap.data();

            if (dados.status === "cancelled") {
                throw new Error("EVENT_CANCELLED");
            }

            if (acao === "cancel") {
                if (dados.ownerUid !== usuarioAtual.uid) {
                    throw new Error("NOT_OWNER");
                }

                transaction.update(eventoRef, {
                    status: "cancelled"
                });

                return;
            }

            if (dados.ownerUid === usuarioAtual.uid) {
                throw new Error("OWNER_CANNOT_REGISTER");
            }

            if (dataParaNumero(dados.eventDate) <= Date.now()) {
                throw new Error("EVENT_FINISHED");
            }

            const participantes = Array.isArray(dados.participants)
                ? dados.participants
                : [];

            const jaInscrito = participantes.some(
                participante => participante.uid === usuarioAtual.uid
            );

            if (acao === "register") {
                if (jaInscrito) {
                    throw new Error("ALREADY_REGISTERED");
                }

                transaction.update(eventoRef, {
                    participants: [
                        ...participantes,
                        {
                            uid: usuarioAtual.uid,
                            name: nomeUsuario(),
                            photoURL: fotoUsuario()
                        }
                    ]
                });

            } else if (acao === "unregister") {
                if (!jaInscrito) {
                    throw new Error("NOT_REGISTERED");
                }

                transaction.update(eventoRef, {
                    participants: participantes.filter(
                        participante => participante.uid !== usuarioAtual.uid
                    )
                });
            }
        });

        if (acao === "register") {
            mostrarToast("Inscrição realizada com sucesso!");
        } else if (acao === "unregister") {
            mostrarToast("Sua inscrição foi cancelada.");
        } else {
            mostrarToast("Evento cancelado com sucesso.");
        }

        await carregarEventos();

    } catch (error) {
        console.error("Erro na ação do evento:", error);

        const mensagens = {
            EVENT_NOT_FOUND: "Esse evento não existe mais.",
            EVENT_CANCELLED: "Esse evento já foi cancelado.",
            NOT_OWNER: "Somente o organizador pode cancelar o evento.",
            OWNER_CANNOT_REGISTER: "Você já é o organizador deste evento.",
            EVENT_FINISHED: "As inscrições para esse evento foram encerradas.",
            ALREADY_REGISTERED: "Você já está inscrito neste evento.",
            NOT_REGISTERED: "Você não está inscrito neste evento."
        };

        mostrarToast(
            mensagens[error.message] ||
            "Não foi possível realizar essa ação. Verifique as regras do Firestore."
        );

        await carregarEventos();
    }
});

/* =========================================
   INICIALIZAÇÃO
========================================= */

if ($("eventDate")) {
    $("eventDate").min = dataLocalParaInput();
}
