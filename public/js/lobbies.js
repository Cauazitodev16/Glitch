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
    query,
    where,
    addDoc,
    serverTimestamp,
    runTransaction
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

const lobbyGrid = $("lobbyGrid");
const lobbyCount = $("lobbyCount");
const emptyState = $("emptyState");

const lobbySearch = $("lobbySearch");
const gameFilter = $("gameFilter");
const statusFilter = $("statusFilter");

const createModal = $("createModal");
const createLobbyForm = $("createLobbyForm");
const createLobbyMessage = $("createLobbyMessage");
const createLobbySubmit = $("createLobbySubmit");

const toast = $("toast");

/* =========================================
   ESTADO
========================================= */

let usuarioAtual = null;
let perfilAtual = {};
let todosLobbies = [];
let carregando = false;
let toastTimer = null;

const jogos = {
    valorant: "Valorant",
    cs2: "Counter-Strike 2",
    "rocket-league": "Rocket League",
    minecraft: "Minecraft",
    outro: "Outro"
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
        return imagem.protocol === "https:" ? imagem.href : "";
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

function membrosDoLobby(lobby) {
    return Array.isArray(lobby.members)
        ? lobby.members
        : [];
}

function lobbyLotado(lobby) {
    const membros = membrosDoLobby(lobby);
    const limite = Number(lobby.maxPlayers) || 4;

    return membros.length >= limite;
}

function usuarioParticipa(lobby) {
    return membrosDoLobby(lobby).some(
        membro => membro.uid === usuarioAtual?.uid
    );
}

function nomeDoJogo(id) {
    return jogos[id] || "Outro jogo";
}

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

        await carregarLobbies();

    } catch (error) {
        console.error("Erro ao iniciar Lobbies:", error);

        mostrarErroCarregamento(
            "Não foi possível carregar os dados. Verifique sua conexão."
        );
    }
});

/* =========================================
   CARREGAR LOBBIES
========================================= */

async function carregarLobbies() {
    if (carregando) return;

    carregando = true;

    if (lobbyGrid) {
        lobbyGrid.innerHTML = `
            <div class="loading-state">
                Carregando salas...
            </div>
        `;
    }

    try {
        const resultado = await getDocs(
            collection(db, "lobbies")
        );

        todosLobbies = resultado.docs.map(documento => ({
            id: documento.id,
            ...documento.data()
        }));

        todosLobbies.sort((a, b) => {
            return dataParaNumero(b.createdAt) -
                dataParaNumero(a.createdAt);
        });

        aplicarFiltros();

    } catch (error) {
        console.error("Erro ao buscar lobbies:", error);

        mostrarErroCarregamento(
            "Não foi possível carregar as salas. Confira as regras do Firestore."
        );

    } finally {
        carregando = false;
    }
}

function mostrarErroCarregamento(mensagem) {
    if (lobbyGrid) {
        lobbyGrid.innerHTML = `
            <div class="loading-state">
                ${escapar(mensagem)}
            </div>
        `;
    }

    if (lobbyCount) {
        lobbyCount.textContent = "Erro ao carregar salas";
    }

    if (emptyState) {
        emptyState.hidden = true;
    }
}

/* =========================================
   FILTROS
========================================= */

function aplicarFiltros() {
    const termo = (lobbySearch?.value || "")
        .trim()
        .toLocaleLowerCase("pt-BR");

    const jogo = gameFilter?.value || "all";
    const disponibilidade = statusFilter?.value || "all";

    const filtrados = todosLobbies.filter(lobby => {
        const titulo = String(lobby.title || "")
            .toLocaleLowerCase("pt-BR");

        const descricao = String(lobby.description || "")
            .toLocaleLowerCase("pt-BR");

        const nomeJogo = nomeDoJogo(lobby.game)
            .toLocaleLowerCase("pt-BR");

        const correspondeTexto =
            titulo.includes(termo) ||
            descricao.includes(termo) ||
            nomeJogo.includes(termo);

        const correspondeJogo =
            jogo === "all" || lobby.game === jogo;

        const lotado = lobbyLotado(lobby);

        const correspondeStatus =
            disponibilidade === "all" ||
            (disponibilidade === "available" && !lotado) ||
            (disponibilidade === "full" && lotado);

        return correspondeTexto &&
            correspondeJogo &&
            correspondeStatus;
    });

    renderizarLobbies(filtrados);
}

lobbySearch?.addEventListener("input", aplicarFiltros);
gameFilter?.addEventListener("change", aplicarFiltros);
statusFilter?.addEventListener("change", aplicarFiltros);

$("refreshLobbies")?.addEventListener("click", carregarLobbies);

/* =========================================
   RENDERIZAR LOBBIES
========================================= */

function renderizarLobbies(lobbies) {
    if (!lobbyGrid) return;

    lobbyGrid.replaceChildren();

    if (lobbyCount) {
        lobbyCount.textContent =
            `${lobbies.length} ${lobbies.length === 1 ? "sala encontrada" : "salas encontradas"}`;
    }

    if (emptyState) {
        emptyState.hidden = lobbies.length !== 0;
    }

    if (!lobbies.length) {
        lobbyGrid.hidden = true;
        return;
    }

    lobbyGrid.hidden = false;

    lobbies.forEach(lobby => {
        lobbyGrid.appendChild(criarCardLobby(lobby));
    });
}

function criarCardLobby(lobby) {
    const card = document.createElement("article");
    card.className = "lobby-card";

    const membros = membrosDoLobby(lobby);
    const limite = Number(lobby.maxPlayers) || 4;
    const lotado = lobbyLotado(lobby);
    const participa = usuarioParticipa(lobby);

    const dono = escapar(lobby.ownerName || "Jogador");
    const titulo = escapar(lobby.title || "Lobby sem nome");
    const descricao = escapar(
        lobby.description || "O criador não adicionou uma descrição."
    );

    const jogo = escapar(nomeDoJogo(lobby.game));

    const fotoDono = lobby.ownerPhoto || "";
    let avatarHTML = escapar(dono.charAt(0).toUpperCase());

    if (fotoDono) {
        try {
            const url = new URL(fotoDono);

            if (url.protocol === "https:") {
                avatarHTML = `<img src="${escapar(url.href)}" alt="">`;
            }
        } catch {
            // Mantém o avatar com a inicial.
        }
    }

    let textoBotao = "Entrar";
    let desabilitado = false;

    if (participa) {
        textoBotao = "Abrir sala";
    } else if (lotado) {
        textoBotao = "Sala lotada";
        desabilitado = true;
    }

    card.innerHTML = `
        <div class="lobby-card-top">
            <span class="game-tag">🎮 ${jogo}</span>
            <span class="status-tag ${lotado ? "full" : ""}">
                ${lotado ? "LOTADO" : "COM VAGAS"}
            </span>
        </div>

        <h3>${titulo}</h3>

        <p class="lobby-description">${descricao}</p>

        <div class="lobby-owner">
            <div class="owner-avatar">${avatarHTML}</div>

            <div class="owner-info">
                <strong>${dono}</strong>
                <small>Criador do lobby</small>
            </div>
        </div>

        <div class="lobby-card-bottom">
            <span class="player-count">
                ♟ ${membros.length}/${limite} jogadores
            </span>

            <button
                type="button"
                class="join-button"
                data-lobby-id="${escapar(lobby.id)}"
                ${desabilitado ? "disabled" : ""}
            >
                ${textoBotao}
            </button>
        </div>
    `;

    const botao = card.querySelector(".join-button");

    if (botao && !desabilitado) {
        botao.addEventListener("click", () => {
            if (participa) {
                abrirSala(lobby.id);
            } else {
                entrarNoLobby(lobby.id, botao);
            }
        });
    }

    return card;
}

function abrirSala(lobbyId) {
    window.location.href = `sala.html?id=${encodeURIComponent(lobbyId)}`;
}

/* =========================================
   CONFIRMAÇÃO PERSONALIZADA DE TROCA DE SALA
========================================= */

function confirmarTrocaDeSala() {
    return new Promise(resolve => {
        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";

        const modal = document.createElement("section");
        modal.className = "modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "confirmarTrocaTitulo");

        const eyebrow = document.createElement("span");
        eyebrow.className = "eyebrow";
        eyebrow.textContent = "GLITCH • TROCA DE SALA";

        const titulo = document.createElement("h2");
        titulo.id = "confirmarTrocaTitulo";
        titulo.textContent = "Mudar de sala?";

        const descricao = document.createElement("p");
        descricao.className = "modal-description";
        descricao.textContent =
            "Ao entrar nesta sala, você sairá da sua sala atual. Tem certeza de que deseja continuar?";

        const botoes = document.createElement("div");
        botoes.style.display = "flex";
        botoes.style.justifyContent = "flex-end";
        botoes.style.flexWrap = "wrap";
        botoes.style.gap = "10px";
        botoes.style.marginTop = "22px";

        const cancelar = document.createElement("button");
        cancelar.type = "button";
        cancelar.className = "refresh-button";
        cancelar.textContent = "Cancelar";
        cancelar.style.padding = "12px 18px";
        cancelar.style.fontSize = "12px";

        const confirmar = document.createElement("button");
        confirmar.type = "button";
        confirmar.className = "primary-button";
        confirmar.textContent = "Sim, mudar de sala";

        botoes.append(cancelar, confirmar);
        modal.append(eyebrow, titulo, descricao, botoes);
        backdrop.appendChild(modal);
        document.body.appendChild(backdrop);

        const overflowAnterior = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        let finalizado = false;

        function finalizar(resultado) {
            if (finalizado) return;
            finalizado = true;

            document.removeEventListener("keydown", aoPressionarTecla);
            backdrop.remove();
            document.body.style.overflow = overflowAnterior;
            resolve(resultado);
        }

        function aoPressionarTecla(event) {
            if (event.key === "Escape") {
                finalizar(false);
            }
        }

        cancelar.addEventListener("click", () => finalizar(false));
        confirmar.addEventListener("click", () => finalizar(true));

        backdrop.addEventListener("click", event => {
            if (event.target === backdrop) {
                finalizar(false);
            }
        });

        document.addEventListener("keydown", aoPressionarTecla);

        cancelar.focus();
    });
}

/* =========================================
   VERIFICAR SALA ATUAL DO USUÁRIO
========================================= */

async function buscarLobbyAtivoDoUsuario() {
    if (!usuarioAtual) return null;

    // Busca em todos os lobbies porque o usuário pode ser participante,
    // e não necessariamente o dono da sala.
    const resultado = await getDocs(collection(db, "lobbies"));

    const lobbyAtivo = resultado.docs.find(documento => {
        const dados = documento.data();
        const membros = Array.isArray(dados.members) ? dados.members : [];

        return membros.some(membro => membro.uid === usuarioAtual.uid);
    });

    return lobbyAtivo
        ? { id: lobbyAtivo.id, ...lobbyAtivo.data() }
        : null;
}

/* =========================================
   MODAL DE CRIAÇÃO
========================================= */

async function abrirModal() {
    if (!createModal) return;

    if (!usuarioAtual) {
        mostrarToast("Faça login para criar um lobby.");
        return;
    }

    try {
        const lobbyExistente = await buscarLobbyAtivoDoUsuario();

        if (lobbyExistente) {
            mostrarToast("Você já tem um lobby criado. Encerre-o antes de criar outro.");
            abrirSala(lobbyExistente.id);
            return;
        }
    } catch (error) {
        console.error("Erro ao verificar lobby existente:", error);
        mostrarToast("Não foi possível verificar se você já tem um lobby. Tente novamente.");
        return;
    }

    createModal.hidden = false;
    document.body.style.overflow = "hidden";

    $("lobbyTitle")?.focus();
}

function fecharModal() {
    if (!createModal) return;

    createModal.hidden = true;
    document.body.style.overflow = "";

    createLobbyMessage.textContent = "";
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
   CRIAR LOBBY
========================================= */

createLobbyForm?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!usuarioAtual) {
        mostrarToast("Faça login para criar um lobby.");
        return;
    }

    const titulo = $("lobbyTitle").value.trim();
    const jogo = $("lobbyGame").value;
    const descricao = $("lobbyDescription").value.trim();
    const limite = Number($("lobbyMaxPlayers").value);

    if (titulo.length < 3) {
        createLobbyMessage.textContent =
            "O nome precisa ter pelo menos 3 caracteres.";
        return;
    }

    if (!jogos[jogo]) {
        createLobbyMessage.textContent =
            "Selecione um jogo válido.";
        return;
    }

    if (descricao.length > 240) {
        createLobbyMessage.textContent =
            "A descrição passou do limite permitido.";
        return;
    }

    if (!Number.isInteger(limite) || limite < 2 || limite > 10) {
        createLobbyMessage.textContent =
            "Escolha um limite entre 2 e 10 jogadores.";
        return;
    }

    createLobbySubmit.disabled = true;
    createLobbySubmit.textContent = "Criando...";
    createLobbyMessage.textContent = "";

    try {
        // Confere novamente no Firestore para impedir uma segunda criação.
        const lobbyExistente = await buscarLobbyAtivoDoUsuario();

        if (lobbyExistente) {
            createLobbyMessage.textContent =
                "Você já tem um lobby criado. Encerre-o antes de criar outro.";
            mostrarToast("Você já tem um lobby ativo.");
            abrirSala(lobbyExistente.id);
            return;
        }

        const novoLobby = {
            title: titulo,
            game: jogo,
            description: descricao,

            ownerUid: usuarioAtual.uid,
            ownerName: nomeUsuario(),
            ownerPhoto: fotoUsuario(),

            maxPlayers: limite,

            members: [
                {
                    uid: usuarioAtual.uid,
                    name: nomeUsuario(),
                    photoURL: fotoUsuario()
                }
            ],

            status: "open",
            createdAt: serverTimestamp()
        };

        const referencia = await addDoc(
            collection(db, "lobbies"),
            novoLobby
        );

        const lobbyCriado = {
            id: referencia.id,
            ...novoLobby,
            createdAt: new Date()
        };

        todosLobbies.unshift(lobbyCriado);

        createLobbyForm.reset();
        fecharModal();

        mostrarToast("Lobby criado! Abrindo sua sala...");
        abrirSala(referencia.id);

    } catch (error) {
        console.error("Erro ao criar lobby:", error);

        if (error.code === "permission-denied") {
            createLobbyMessage.textContent =
                "O Firebase ainda está bloqueando a criação de salas. As regras de segurança precisam ser atualizadas.";
        } else {
            createLobbyMessage.textContent =
                "Não foi possível criar o lobby. Tente novamente.";
        }

    } finally {
        createLobbySubmit.disabled = false;
        createLobbySubmit.textContent = "Criar sala";
    }
});

/* =========================================
   ENTRAR NO LOBBY
========================================= */

async function entrarNoLobby(lobbyId, botao) {
    if (!usuarioAtual) {
        mostrarToast("Faça login para entrar em uma sala.");
        return;
    }

    const lobbyAtual = todosLobbies.find(
        lobby => lobby.id === lobbyId
    );

    if (!lobbyAtual) {
        mostrarToast("Esse lobby não está mais disponível.");
        await carregarLobbies();
        return;
    }

    if (usuarioParticipa(lobbyAtual)) {
        abrirSala(lobbyId);
        return;
    }

    if (lobbyLotado(lobbyAtual)) {
        mostrarToast("Essa sala está lotada.");
        await carregarLobbies();
        return;
    }

    // Descobre se o usuário já participa de outra sala.
    let lobbyAnterior = null;

    try {
        lobbyAnterior = await buscarLobbyAtivoDoUsuario();
    } catch (error) {
        console.error("Erro ao verificar sala atual:", error);
        mostrarToast("Não foi possível verificar sua sala atual. Tente novamente.");
        return;
    }

    if (lobbyAnterior?.id === lobbyId) {
        abrirSala(lobbyId);
        return;
    }

    // Confirma antes de sair da sala atual usando a janela visual do Glitch.
    if (lobbyAnterior) {
        const confirmou = await confirmarTrocaDeSala();

        if (!confirmou) {
            return;
        }
    }

    const textoOriginal = botao.textContent;

    botao.disabled = true;
    botao.textContent = "Entrando...";

    try {
        const referenciaDestino = doc(db, "lobbies", lobbyId);
        const referenciaAnterior = lobbyAnterior
            ? doc(db, "lobbies", lobbyAnterior.id)
            : null;

        await runTransaction(db, async transaction => {
            // Todas as leituras acontecem antes das gravações.
            const destinoSnapshot = await transaction.get(referenciaDestino);
            const anteriorSnapshot = referenciaAnterior
                ? await transaction.get(referenciaAnterior)
                : null;

            if (!destinoSnapshot.exists()) {
                throw new Error("LOBBY_NOT_FOUND");
            }

            const destino = destinoSnapshot.data();
            const membrosDestino = membrosDoLobby(destino);
            const limite = Number(destino.maxPlayers) || 4;

            if (membrosDestino.some(membro => membro.uid === usuarioAtual.uid)) {
                throw new Error("ALREADY_MEMBER");
            }

            if (membrosDestino.length >= limite) {
                throw new Error("LOBBY_FULL");
            }

            // Se o usuário estava em outra sala, primeiro o remove dela.
            if (anteriorSnapshot?.exists()) {
                const dadosAnteriores = anteriorSnapshot.data();
                const membrosAnteriores = membrosDoLobby(dadosAnteriores);
                const participaDaAnterior = membrosAnteriores.some(
                    membro => membro.uid === usuarioAtual.uid
                );

                if (participaDaAnterior) {
                    // Pela regra atual, o dono encerra a própria sala ao sair.
                    if (dadosAnteriores.ownerUid === usuarioAtual.uid) {
                        transaction.delete(referenciaAnterior);
                    } else {
                        const novosMembrosAnteriores = membrosAnteriores.filter(
                            membro => membro.uid !== usuarioAtual.uid
                        );

                        transaction.update(referenciaAnterior, {
                            members: novosMembrosAnteriores,
                            status: "open"
                        });
                    }
                }
            }

            const novoMembro = {
                uid: usuarioAtual.uid,
                name: nomeUsuario(),
                photoURL: fotoUsuario()
            };

            const novosMembrosDestino = [...membrosDestino, novoMembro];

            transaction.update(referenciaDestino, {
                members: novosMembrosDestino,
                status: novosMembrosDestino.length >= limite
                    ? "full"
                    : "open"
            });
        });

        mostrarToast("Você entrou no lobby! Abrindo a sala...");
        abrirSala(lobbyId);

    } catch (error) {
        console.error("Erro ao entrar no lobby:", error);

        if (error.message === "LOBBY_FULL") {
            mostrarToast("Essa sala acabou de ficar lotada. Você continua na sua sala atual.");
        } else if (error.message === "ALREADY_MEMBER") {
            mostrarToast("Você já participa dessa sala.");
            abrirSala(lobbyId);
        } else if (error.message === "LOBBY_NOT_FOUND") {
            mostrarToast("Esse lobby não existe mais. Você continua na sua sala atual.");
        } else if (error.code === "permission-denied") {
            mostrarToast(
                "O Firebase bloqueou a alteração. Você continua na sua sala atual; confira as regras do Firestore."
            );
        } else {
            mostrarToast("Não foi possível entrar. Você continua na sua sala atual. Tente novamente.");
        }

        await carregarLobbies();

    } finally {
        if (botao.isConnected) {
            botao.disabled = false;
            botao.textContent = textoOriginal;
        }
    }
}