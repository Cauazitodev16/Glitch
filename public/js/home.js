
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
    limit
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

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

const $ = selector => document.querySelector(selector);

let usuarioAtual = null;
let temporizadorBusca = null;
let ultimaBusca = 0;

const searchInput = $("#searchInput");
const searchResults = $("#searchResults");
const themeToggle = $("#themeToggle");

const bloqueioCache = new Map();

function nomeDoJogador(usuario = {}) {
    return usuario.displayName || usuario.name || "Jogador";
}

function fotoSegura(url) {
    if (typeof url !== "string" || !url.trim()) {
        return "";
    }

    try {
        const imagem = new URL(url);

        return imagem.protocol === "https:"
            ? imagem.href
            : "";
    } catch {
        return "";
    }
}

function criarAvatarNeutro(bloqueado = false, nome = "Jogador") {
    let conteudo;

    if (bloqueado) {
        conteudo = `
            <circle cx="50" cy="35" r="18" fill="#fff"/>
            <path d="M15 91c2-22 16-34 35-34s33 12 35 34" fill="#fff"/>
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
            >${inicial.replace(/[&<>"']/g, "")}</text>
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

// Verifica se o usuário atual bloqueou o jogador pesquisado.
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
        return false;
    }
}

// Cria a imagem do jogador.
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

// AUTENTICAÇÃO E PERFIL PÚBLICO

onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    usuarioAtual = user;

    try {
        const referencia = doc(db, "users", user.uid);
        const resultado = await getDoc(referencia);

        if (!resultado.exists()) {
            console.error("Perfil do usuário não encontrado.");
            return;
        }

        const dados = resultado.data();

        const username = $("#username");

        if (username) {
            username.textContent = nomeDoJogador(dados);
        }

        // Publica somente informações públicas.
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
            postsCount: dados.postsCount || 0,
            friendsCount: dados.friendsCount || 0,
            eventsCount: dados.eventsCount || 0,
            updatedAt: new Date().toISOString()
        };

        await setDoc(
            doc(db, "publicUsers", user.uid),
            perfilPublico
        );

    } catch (error) {
        console.error(
            "Erro ao preparar perfil público:",
            error
        );
    }

    carregarEstatisticas();
});

// ESTATÍSTICAS

async function carregarEstatisticas() {
    const totalUsers = $("#totalUsers");
    const totalLobbies = $("#totalLobbies");
    const totalEvents = $("#totalEvents");

    try {
        const usuarios = await getCountFromServer(
            collection(db, "publicUsers")
        );

        if (totalUsers) {
            totalUsers.textContent = usuarios.data().count;
        }
    } catch (error) {
        console.error("Erro ao contar jogadores:", error);
    }

    try {
        const lobbies = await getCountFromServer(
            collection(db, "lobbies")
        );

        if (totalLobbies) {
            totalLobbies.textContent = lobbies.data().count;
        }
    } catch (error) {
        console.error("Erro ao contar lobbies:", error);
    }

    try {
        const eventos = await getCountFromServer(
            collection(db, "events")
        );

        if (totalEvents) {
            totalEvents.textContent = eventos.data().count;
        }
    } catch (error) {
        console.error("Erro ao contar eventos:", error);
    }
}

// BUSCA DE JOGADORES

function mostrarMensagemBusca(texto) {
    if (!searchResults) return;

    searchResults.replaceChildren();

    const mensagem = document.createElement("div");
    mensagem.className = "search-message";
    mensagem.textContent = texto;

    searchResults.appendChild(mensagem);
    searchResults.classList.add("visible");
}

async function criarResultado(usuario) {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "search-result";
    botao.setAttribute("role", "option");

    const bloqueado = await usuarioBloqueado(usuario.uid);

    botao.appendChild(
        criarImagemUsuario(usuario, bloqueado)
    );

    const informacoes = document.createElement("div");
    informacoes.className = "search-result-info";

    const nome = document.createElement("strong");
    nome.textContent = nomeDoJogador(usuario);

    const bio = document.createElement("small");
    bio.textContent = bloqueado
        ? "Usuário bloqueado"
        : (usuario.bio || "Sem biografia");

    informacoes.append(nome, bio);
    botao.appendChild(informacoes);

    botao.addEventListener("click", () => {
        window.location.href =
            `perfil-publico.html?uid=${encodeURIComponent(usuario.uid)}`;
    });

    return botao;
}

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

        const jogadores = resultado.docs.map(documento => ({
            uid: documento.id,
            ...documento.data()
        })).filter(usuario => usuario.uid !== usuarioAtual?.uid);

        const resultados = await Promise.all(
            jogadores.map(usuario => criarResultado(usuario))
        );

        if (numeroBusca !== ultimaBusca) {
            return;
        }

        searchResults.replaceChildren();

        if (!resultados.length) {
            mostrarMensagemBusca("Nenhum jogador encontrado.");
            return;
        }

        resultados.forEach(resultado => {
            searchResults.appendChild(resultado);
        });

        searchResults.classList.add("visible");

    } catch (error) {
        console.error("Erro na busca:", error);

        if (numeroBusca === ultimaBusca) {
            mostrarMensagemBusca(
                "Não foi possível pesquisar. Verifique as regras do Firestore."
            );
        }
    }
}

if (searchInput && searchResults) {
    searchInput.addEventListener("input", () => {
        clearTimeout(temporizadorBusca);

        const termo = searchInput.value.trim();

        temporizadorBusca = setTimeout(() => {
            pesquisarJogadores(termo);
        }, 300);
    });

    searchInput.addEventListener("focus", () => {
        if (searchInput.value.trim().length >= 2) {
            pesquisarJogadores(searchInput.value.trim());
        }
    });

    document.addEventListener("click", event => {
        if (!event.target.closest(".search-wrap")) {
            searchResults.classList.remove("visible");
        }
    });
}

// TEMA CLARO E ESCURO

function atualizarBotaoTema() {
    if (!themeToggle) return;

    const claro = document.body.classList.contains("light-mode");

    themeToggle.textContent = claro
        ? "🌙 Modo escuro"
        : "☀️ Modo claro";
}

const temaSalvo = localStorage.getItem("tema");

if (temaSalvo === "claro") {
    document.body.classList.add("light-mode");
}

atualizarBotaoTema();

if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        document.body.classList.toggle("light-mode");

        const temaAtual = document.body.classList.contains("light-mode")
            ? "claro"
            : "escuro";

        localStorage.setItem("tema", temaAtual);

        atualizarBotaoTema();
    });
}
