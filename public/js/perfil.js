
import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signOut,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// CONFIGURAÇÃO FIREBASE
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

let usuarioAtual = null;
let dadosPerfil = null;
let perfilCarregado = false;

const $ = (seletor) => document.querySelector(seletor);

// MENSAGENS
function mensagem(seletor, texto) {
    const elemento = $(seletor);

    if (elemento) {
        elemento.textContent = texto;
    }
}

function atualizarTexto(seletor, texto) {
    const elemento = $(seletor);

    if (elemento) {
        elemento.textContent = texto ?? "";
    }
}

// VALIDAR IMAGENS
function imagemSegura(url) {
    if (!url || typeof url !== "string") {
        return "";
    }

    try {
        const endereco = new URL(url);

        return endereco.protocol === "https:"
            ? endereco.href
            : "";
    } catch {
        return "";
    }
}

// REFERÊNCIAS FIRESTORE
function referenciaPerfil() {
    return doc(db, "users", usuarioAtual.uid);
}

function referenciaPublica() {
    return doc(db, "publicUsers", usuarioAtual.uid);
}

// MONTAR DADOS PÚBLICOS
function montarDadosPublicos(dados) {
    const nome = dados.name || "Jogador";

    const jogos = Array.isArray(dados.favoriteGames)
        ? dados.favoriteGames
        : [];

    const emblemas = Array.isArray(dados.badges)
        ? dados.badges
        : [];

    const publicacoes = Array.isArray(dados.posts)
        ? dados.posts
        : [];

    return {
        uid: usuarioAtual.uid,

        name: nome,
        displayName: nome,
        nameLower: nome.toLowerCase(),

        bio: dados.bio || "",
        about: dados.about || "",

        photoURL: imagemSegura(dados.photoURL),
        coverURL: imagemSegura(dados.coverURL),

        status: dados.status || "offline",
        platform: dados.platform || "",

        favoriteGames: jogos,
        badges: emblemas,
        posts: publicacoes,

        postsCount: dados.postsCount ?? publicacoes.length,
        friendsCount: dados.friendsCount ?? 0,
        eventsCount: dados.eventsCount ?? 0
    };
}

// SALVAR PERFIL PRIVADO E PÚBLICO
async function salvarDados(dados) {
    if (!usuarioAtual || !dadosPerfil) {
        throw new Error("Perfil ainda não carregado.");
    }

    const perfilRef = referenciaPerfil();
    const publicoRef = referenciaPublica();

    const novosDados = {
        ...dadosPerfil,
        ...dados
    };

    const dadosPublicos = montarDadosPublicos(novosDados);

    // PRIMEIRO: SALVAR PERFIL PRIVADO
    try {
        await setDoc(
            perfilRef,
            dados,
            { merge: true }
        );

        console.log("Perfil privado salvo com sucesso.");

    } catch (erro) {
        console.error("ERRO AO SALVAR PERFIL PRIVADO");
        console.error("Código:", erro.code);
        console.error("Mensagem:", erro.message);

        throw erro;
    }

    // SEGUNDO: VERIFICAR E SALVAR PERFIL PÚBLICO
    try {
        const publicoAtual = await getDoc(publicoRef);

        if (
            publicoAtual.exists() &&
            publicoAtual.data().uid !== usuarioAtual.uid
        ) {
            throw new Error(
                "O UID do documento público não corresponde ao usuário autenticado."
            );
        }

        await setDoc(
            publicoRef,
            dadosPublicos,
            { merge: true }
        );

        console.log("Perfil público sincronizado com sucesso.");

    } catch (erro) {
        console.error("ERRO AO SALVAR PERFIL PÚBLICO");
        console.error("Código:", erro.code);
        console.error("Mensagem:", erro.message);

        throw erro;
    }

    Object.assign(dadosPerfil, dados);
}

// CARREGAR PERFIL
async function carregarPerfil(user) {
    const perfilRef = doc(db, "users", user.uid);
    const publicoRef = doc(db, "publicUsers", user.uid);

    const resultado = await getDoc(perfilRef);

    if (resultado.exists()) {
        dadosPerfil = resultado.data();

    } else {
        dadosPerfil = {
            uid: user.uid,
            name: user.displayName || "Jogador",
            email: user.email || "",

            bio: "",
            about: "",

            photoURL: user.photoURL || "",
            coverURL: "",

            status: "offline",
            platform: "",
            accentColor: "#ff7a18",

            favoriteGames: [],
            badges: [],
            posts: [],

            postsCount: 0,
            friendsCount: 0,
            eventsCount: 0
        };

        const batch = writeBatch(db);

        batch.set(perfilRef, dadosPerfil);

        batch.set(
            publicoRef,
            montarDadosPublicos(dadosPerfil),
            { merge: true }
        );

        await batch.commit();
    }

    // NÃO FAZER SINCRONIZAÇÃO AUTOMÁTICA AQUI.
    // A sincronização acontece em salvarDados().

    renderizarPerfil();

    perfilCarregado = true;
}

// RENDERIZAR PERFIL
function renderizarPerfil() {
    if (!dadosPerfil) return;

    atualizarTexto(
        "#username",
        dadosPerfil.name || "Jogador"
    );

    atualizarTexto(
        "#userBio",
        dadosPerfil.bio || "Adicione uma biografia."
    );

    atualizarTexto(
        "#aboutText",
        dadosPerfil.about || "Ainda não adicionou informações."
    );

    const posts = Array.isArray(dadosPerfil.posts)
        ? dadosPerfil.posts
        : [];

    atualizarTexto(
        "#postsCount",
        dadosPerfil.postsCount ?? posts.length
    );

    atualizarTexto(
        "#friendsCount",
        dadosPerfil.friendsCount ?? 0
    );

    atualizarTexto(
        "#eventsCount",
        dadosPerfil.eventsCount ?? 0
    );

    // STATUS
    const status = dadosPerfil.status || "offline";
    const statusBadge = $("#statusBadge");

    if (statusBadge) {
        const nomes = {
            online: "● Disponível",
            away: "● Ausente",
            offline: "● Offline"
        };

        statusBadge.textContent =
            nomes[status] || "● Offline";

        statusBadge.className =
            `status-badge status-${status}`;
    }

    // PLATAFORMA
    const plataforma = dadosPerfil.platform || "";

    atualizarTexto(
        "#platformBadge",
        plataforma
            ? `🎮 ${plataforma}`
            : "🎮 Plataforma não definida"
    );

    // AVATAR
    const avatar = $("#avatar");
    const foto = imagemSegura(dadosPerfil.photoURL);

    if (avatar) {
        avatar.replaceChildren();

        if (foto) {
            const img = document.createElement("img");

            img.src = foto;
            img.alt = "Foto de perfil";

            img.onerror = () => {
                avatar.replaceChildren();

                avatar.textContent = obterIniciais(
                    dadosPerfil.name
                );
            };

            avatar.appendChild(img);

        } else {
            avatar.textContent = obterIniciais(
                dadosPerfil.name
            );
        }
    }

    // CAPA
    const capa = imagemSegura(dadosPerfil.coverURL);
    const cover = $("#cover");

    if (cover) {
        cover.style.backgroundImage = capa
            ? `url("${capa}")`
            : "";
    }

    // PREFERÊNCIAS
    if ($("#statusSelect")) {
        $("#statusSelect").value = status;
    }

    if ($("#platformSelect")) {
        $("#platformSelect").value = plataforma;
    }

    if ($("#accentColor")) {
        $("#accentColor").value =
            dadosPerfil.accentColor || "#ff7a18";

        document.documentElement.style.setProperty(
            "--accent",
            $("#accentColor").value
        );
    }

    renderizarJogos();
    renderizarEmblemas();
    renderizarPublicacoes();
}

// INICIAIS DO AVATAR
function obterIniciais(nome) {
    const partes = String(nome || "Jogador")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (partes.length === 0) {
        return "J";
    }

    if (partes.length === 1) {
        return partes[0].substring(0, 2).toUpperCase();
    }

    return (
        partes[0][0] +
        partes[partes.length - 1][0]
    ).toUpperCase();
}

// MODAL DE EDIÇÃO
const profileEditModal = $("#profileEditModal");

function abrirModalPerfil() {
    if (!dadosPerfil || !profileEditModal) return;

    $("#editNameInput").value = dadosPerfil.name || "";
    $("#editBioInput").value = dadosPerfil.bio || "";
    $("#editAboutInput").value = dadosPerfil.about || "";

    mensagem("#profileEditMessage", "");

    profileEditModal.hidden = false;
    document.body.classList.add("modal-open");

    $("#editNameInput")?.focus();
}

function fecharModalPerfil() {
    if (!profileEditModal) return;

    profileEditModal.hidden = true;
    document.body.classList.remove("modal-open");
}

$("#editProfileBtn")?.addEventListener(
    "click",
    abrirModalPerfil
);

document.querySelectorAll("[data-close-modal]").forEach((botao) => {
    botao.addEventListener("click", fecharModalPerfil);
});

$("#cancelProfileEdit")?.addEventListener(
    "click",
    fecharModalPerfil
);

document.addEventListener("keydown", (evento) => {
    if (
        evento.key === "Escape" &&
        profileEditModal &&
        !profileEditModal.hidden
    ) {
        fecharModalPerfil();
    }
});

// SALVAR EDIÇÃO DO PERFIL
$("#saveProfileEdit")?.addEventListener("click", async () => {
    if (!dadosPerfil) return;

    const nome =
        $("#editNameInput")?.value.trim() || "Jogador";

    const bio =
        $("#editBioInput")?.value.trim() || "";

    const sobre =
        $("#editAboutInput")?.value.trim() || "";

    if (nome.length > 40) {
        mensagem(
            "#profileEditMessage",
            "O nome deve ter no máximo 40 caracteres."
        );

        return;
    }

    if (bio.length > 160) {
        mensagem(
            "#profileEditMessage",
            "A biografia deve ter no máximo 160 caracteres."
        );

        return;
    }

    const botaoSalvar = $("#saveProfileEdit");

    botaoSalvar.disabled = true;
    botaoSalvar.textContent = "Salvando...";

    try {
        await salvarDados({
            name: nome,
            bio,
            about: sobre
        });

        renderizarPerfil();
        fecharModalPerfil();

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#profileEditMessage",
            "Não foi possível salvar seu perfil. Tente novamente."
        );

    } finally {
        botaoSalvar.disabled = false;
        botaoSalvar.textContent = "Salvar alterações";
    }
});

// FOTO DE PERFIL
$("#previewPhotoBtn")?.addEventListener("click", () => {
    const url = imagemSegura(
        $("#photoUrlInput")?.value.trim()
    );

    if (!url) {
        mensagem(
            "#photoMessage",
            "Insira um link HTTPS válido."
        );

        return;
    }

    const preview = $("#photoPreview");

    if (!preview) return;

    preview.src = url;
    preview.hidden = false;

    mensagem("#photoMessage", "Prévia carregada.");
});

$("#savePhotoBtn")?.addEventListener("click", async () => {
    const url = imagemSegura(
        $("#photoUrlInput")?.value.trim()
    );

    if (!url) {
        mensagem(
            "#photoMessage",
            "Insira um link HTTPS válido."
        );

        return;
    }

    try {
        await salvarDados({
            photoURL: url
        });

        renderizarPerfil();

        mensagem(
            "#photoMessage",
            "Foto salva e sincronizada com as mensagens!"
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#photoMessage",
            "Não foi possível salvar a foto."
        );
    }
});

// CAPA
$("#previewCoverBtn")?.addEventListener("click", () => {
    const url = imagemSegura(
        $("#coverUrlInput")?.value.trim()
    );

    if (!url) {
        mensagem(
            "#coverMessage",
            "Insira um link HTTPS válido."
        );

        return;
    }

    const preview = $("#coverPreview");

    if (!preview) return;

    preview.src = url;
    preview.hidden = false;

    mensagem("#coverMessage", "Prévia carregada.");
});

$("#saveCoverBtn")?.addEventListener("click", async () => {
    const url = imagemSegura(
        $("#coverUrlInput")?.value.trim()
    );

    if (!url) {
        mensagem(
            "#coverMessage",
            "Insira um link HTTPS válido."
        );

        return;
    }

    try {
        await salvarDados({
            coverURL: url
        });

        renderizarPerfil();

        mensagem(
            "#coverMessage",
            "Capa salva com sucesso!"
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#coverMessage",
            "Não foi possível salvar a capa."
        );
    }
});

// PREFERÊNCIAS
$("#savePreferencesBtn")?.addEventListener("click", async () => {
    const status =
        $("#statusSelect")?.value || "offline";

    const platform =
        $("#platformSelect")?.value || "";

    const accentColor =
        $("#accentColor")?.value || "#ff7a18";

    if (!["online", "away", "offline"].includes(status)) {
        mensagem(
            "#preferencesMessage",
            "Selecione um status válido."
        );

        return;
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(accentColor)) {
        mensagem(
            "#preferencesMessage",
            "Selecione uma cor válida."
        );

        return;
    }

    try {
        await salvarDados({
            status,
            platform,
            accentColor
        });

        document.documentElement.style.setProperty(
            "--accent",
            accentColor
        );

        renderizarPerfil();

        mensagem(
            "#preferencesMessage",
            "Preferências salvas e sincronizadas!"
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#preferencesMessage",
            "Erro ao salvar preferências."
        );
    }
});

// JOGOS FAVORITOS
function renderizarJogos() {
    const container = $("#favoriteGames");

    if (!container) return;

    container.replaceChildren();

    const jogos = Array.isArray(dadosPerfil.favoriteGames)
        ? dadosPerfil.favoriteGames
        : [];

    if (!jogos.length) {
        container.textContent = "Nenhum jogo adicionado.";
        return;
    }

    jogos.forEach((jogo, indice) => {
        const card = document.createElement("div");

        card.className = "game-card";

        const nome = typeof jogo === "string"
            ? jogo
            : jogo.name;

        const imagem = typeof jogo === "object"
            ? imagemSegura(jogo.imageURL)
            : "";

        if (imagem) {
            const img = document.createElement("img");

            img.src = imagem;
            img.alt = nome || "Jogo favorito";
            img.loading = "lazy";

            img.onerror = () => {
                img.replaceWith(
                    criarPlaceholderJogo()
                );
            };

            card.appendChild(img);

        } else {
            card.appendChild(criarPlaceholderJogo());
        }

        const titulo = document.createElement("p");

        titulo.textContent = nome || "Jogo";

        card.appendChild(titulo);

        const remover = document.createElement("button");

        remover.type = "button";
        remover.className = "remove-game";
        remover.textContent = "×";

        remover.setAttribute(
            "aria-label",
            "Remover jogo"
        );

        remover.addEventListener("click", () => {
            removerJogo(indice);
        });

        card.appendChild(remover);

        container.appendChild(card);
    });
}

function criarPlaceholderJogo() {
    const placeholder = document.createElement("div");

    placeholder.className = "game-placeholder";
    placeholder.textContent = "🎮";

    return placeholder;
}

// ADICIONAR JOGO
$("#addGameBtn")?.addEventListener("click", async () => {
    if (!dadosPerfil) return;

    const nome = $("#gameNameInput")?.value.trim();

    const imagemInformada =
        $("#gameImageInput")?.value.trim();

    if (!nome) {
        mensagem(
            "#gamesMessage",
            "Digite o nome do jogo."
        );

        return;
    }

    if (
        imagemInformada &&
        !imagemSegura(imagemInformada)
    ) {
        mensagem(
            "#gamesMessage",
            "O link da imagem precisa ser HTTPS."
        );

        return;
    }

    const jogos = [
        ...(dadosPerfil.favoriteGames || [])
    ];

    jogos.push({
        name: nome,
        imageURL: imagemSegura(imagemInformada)
    });

    try {
        await salvarDados({
            favoriteGames: jogos
        });

        $("#gameNameInput").value = "";
        $("#gameImageInput").value = "";

        renderizarJogos();

        mensagem(
            "#gamesMessage",
            "Jogo adicionado!"
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#gamesMessage",
            "Não foi possível adicionar o jogo."
        );
    }
});

// REMOVER JOGO
async function removerJogo(indice) {
    const jogos = [
        ...(dadosPerfil.favoriteGames || [])
    ];

    jogos.splice(indice, 1);

    try {
        await salvarDados({
            favoriteGames: jogos
        });

        renderizarJogos();

        mensagem(
            "#gamesMessage",
            "Jogo removido."
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#gamesMessage",
            "Não foi possível remover o jogo."
        );
    }
}

// EMBLEMAS
function renderizarEmblemas() {
    const selecionados = Array.isArray(dadosPerfil.badges)
        ? dadosPerfil.badges
        : [];

    const nomesEmblemas = {
        first_post: "Primeira publicação",
        explorer: "Explorador",
        team_player: "Espírito de equipe",
        game_master: "Mestre dos jogos",
        creator: "Criador"
    };

    document.querySelectorAll(
        "#badgesList input[type='checkbox']"
    ).forEach((checkbox) => {
        checkbox.checked = selecionados.includes(
            checkbox.value
        );
    });

    const exibicao = $("#badgesDisplay");

    if (!exibicao) return;

    exibicao.replaceChildren();

    if (!selecionados.length) {
        const vazio = document.createElement("span");

        vazio.className = "empty-message";
        vazio.textContent = "Nenhum emblema selecionado.";

        exibicao.appendChild(vazio);

        return;
    }

    selecionados.forEach((codigo) => {
        const emblema = document.createElement("span");

        emblema.className = "badge-display-item";

        emblema.textContent =
            nomesEmblemas[codigo] || codigo;

        exibicao.appendChild(emblema);
    });
}

// SALVAR EMBLEMAS
$("#saveBadgesBtn")?.addEventListener("click", async () => {
    const badges = Array.from(
        document.querySelectorAll(
            "#badgesList input[type='checkbox']:checked"
        )
    ).map((checkbox) => checkbox.value);

    try {
        await salvarDados({
            badges
        });

        renderizarEmblemas();

        mensagem(
            "#badgesMessage",
            "Emblemas salvos!"
        );

    } catch (erro) {
        console.error(erro);

        mensagem(
            "#badgesMessage",
            "Não foi possível salvar os emblemas."
        );
    }
});

// PUBLICAÇÕES
function renderizarPublicacoes() {
    const container = $("#postsList");

    if (!container) return;

    container.replaceChildren();

    const posts = Array.isArray(dadosPerfil.posts)
        ? dadosPerfil.posts
        : [];

    if (!posts.length) {
        const vazio = document.createElement("p");

        vazio.className = "empty-message";
        vazio.textContent = "Nenhuma publicação ainda.";

        container.appendChild(vazio);

        return;
    }

    [...posts].reverse().forEach((post) => {
        const artigo = document.createElement("article");

        artigo.className = "post-card";

        const autor = document.createElement("div");

        autor.className = "post-author";

        const nomeAutor = document.createElement("strong");

        nomeAutor.textContent =
            post.author || dadosPerfil.name || "Jogador";

        autor.appendChild(nomeAutor);

        const textoPost = document.createElement("p");

        textoPost.className = "post-text";
        textoPost.textContent = post.text || "";

        artigo.append(autor, textoPost);

        const imagemUrl = imagemSegura(post.imageURL);

        if (imagemUrl) {
            const imagem = document.createElement("img");

            imagem.className = "post-image";
            imagem.src = imagemUrl;
            imagem.alt = "Imagem da publicação";
            imagem.loading = "lazy";

            artigo.appendChild(imagem);
        }

        container.appendChild(artigo);
    });
}

// CRIAR PUBLICAÇÃO
$("#publishPostBtn")?.addEventListener("click", async () => {
    if (!dadosPerfil) return;

    const textoPost =
        $("#postTextInput")?.value.trim();

    const imagemInformada =
        $("#postImageInput")?.value.trim();

    if (!textoPost && !imagemInformada) {
        mensagem(
            "#postMessage",
            "Escreva algo ou adicione um link de imagem."
        );

        return;
    }

    if (
        imagemInformada &&
        !imagemSegura(imagemInformada)
    ) {
        mensagem(
            "#postMessage",
            "O link da imagem precisa ser HTTPS."
        );

        return;
    }

    const posts = [
        ...(dadosPerfil.posts || [])
    ];

    posts.push({
        text: textoPost,
        imageURL: imagemSegura(imagemInformada),
        author: dadosPerfil.name || "Jogador",
        createdAt: new Date().toISOString()
    });

    try {
        await salvarDados({
            posts,
            postsCount: posts.length
        });

        $("#postTextInput").value = "";
        $("#postImageInput").value = "";

        renderizarPublicacoes();

        atualizarTexto(
            "#postsCount",
            posts.length
        );

        mensagem(
            "#postMessage",
            "Publicação criada!"
        );

    } catch (erro) {
        console.error("ERRO AO PUBLICAR:", erro);

        mensagem(
            "#postMessage",
            "Não foi possível publicar."
        );
    }
});

// TEMA
const themeToggle = $("#themeToggle");

function aplicarTema(tema) {
    document.body.classList.toggle(
        "light-theme",
        tema === "light"
    );

    document.body.classList.toggle(
        "light-mode",
        tema === "light"
    );

    if (themeToggle) {
        themeToggle.textContent =
            tema === "light"
                ? "🌙 Modo escuro"
                : "☀️ Modo claro";
    }
}

const temaSalvo =
    localStorage.getItem("tema") || "dark";

aplicarTema(temaSalvo);

themeToggle?.addEventListener("click", () => {
    const temaAtual =
        document.body.classList.contains("light-theme") ||
        document.body.classList.contains("light-mode")
            ? "light"
            : "dark";

    const novoTema =
        temaAtual === "light" ? "dark" : "light";

    localStorage.setItem("tema", novoTema);

    aplicarTema(novoTema);
});

// SAIR
$("#logoutBtn")?.addEventListener("click", async () => {
    try {
        await signOut(auth);

        window.location.replace("index.html");

    } catch (erro) {
        console.error(erro);

        alert("Não foi possível sair da conta.");
    }
});

// AUTENTICAÇÃO
async function iniciarAutenticacao() {
    try {
        await setPersistence(
            auth,
            browserLocalPersistence
        );

        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                if (!perfilCarregado) {
                    window.location.replace("index.html");
                }

                return;
            }

            usuarioAtual = user;

            try {
                await carregarPerfil(user);

            } catch (erro) {
                console.error(
                    "Erro ao carregar perfil:",
                    erro
                );

                alert(
                    "Não foi possível carregar seu perfil. Verifique as regras do Firestore."
                );
            }
        });

    } catch (erro) {
        console.error(
            "Erro ao iniciar autenticação:",
            erro
        );

        alert(
            "Não foi possível verificar sua sessão. Confira a configuração do Firebase."
        );
    }
}

iniciarAutenticacao();
