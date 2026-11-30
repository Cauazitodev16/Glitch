import {
    bloquearUsuario,
    desbloquearUsuario,
    usuarioEstaBloqueado,
    denunciarUsuario
} from "./safety.js";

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
    doc,
    getDoc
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

const $ = (seletor) => document.querySelector(seletor);

function imagemSegura(url) {
    if (typeof url !== "string" || !url.trim()) {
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

function texto(seletor, valor) {
    const elemento = $(seletor);

    if (elemento) {
        elemento.textContent = valor ?? "";
    }
}

function mostrarMensagem(valor) {
    const mensagem = $("#profileMessage");
    const conteudo = $("#profileContent");

    if (mensagem) {
        mensagem.textContent = valor;
        mensagem.hidden = false;
    }

    if (conteudo) {
        conteudo.hidden = true;
    }
}

function criarElemento(tag, classe, conteudo) {
    const elemento = document.createElement(tag);

    if (classe) {
        elemento.className = classe;
    }

    if (conteudo !== undefined) {
        elemento.textContent = conteudo;
    }

    return elemento;
}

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
        partes[0][0] + partes[partes.length - 1][0]
    ).toUpperCase();
}

function renderizarAvatar(dados) {
    const avatar = $("#publicAvatar");

    if (!avatar) return;

    avatar.replaceChildren();

    const foto = imagemSegura(dados.photoURL);

    if (foto) {
        const imagem = document.createElement("img");

        imagem.src = foto;
        imagem.alt = "Foto de perfil";

        imagem.onerror = () => {
            avatar.replaceChildren();
            avatar.textContent = obterIniciais(
                dados.name || dados.displayName
            );
        };

        avatar.appendChild(imagem);
    } else {
        avatar.textContent = obterIniciais(
            dados.name || dados.displayName
        );
    }
}

function renderizarCapa(dados) {
    const capa = $("#publicCover");

    if (!capa) return;

    const url = imagemSegura(dados.coverURL);

    capa.style.backgroundImage = url
        ? `url("${url}")`
        : "";
}

function renderizarStatus(dados) {
    const statusPermitidos = [
        "online",
        "away",
        "offline"
    ];

    const status = statusPermitidos.includes(dados.status)
        ? dados.status
        : "offline";

    const nomes = {
        online: "● Disponível",
        away: "● Ausente",
        offline: "● Offline"
    };

    const badge = $("#publicStatus");

    if (badge) {
        badge.textContent = nomes[status];
        badge.className = `status-badge status-${status}`;
    }

    const plataforma = typeof dados.platform === "string"
        ? dados.platform
        : "";

    const textoPlataforma = plataforma
        ? `🎮 ${plataforma}`
        : "🎮 Plataforma não definida";

    texto("#publicPlatform", textoPlataforma);
    texto("#publicPlatformInfo", textoPlataforma);
    texto("#publicStatusInfo", nomes[status]);
}

function renderizarJogos(jogos) {
    const container = $("#publicGames");

    if (!container) return;

    container.replaceChildren();

    if (!jogos.length) {
        container.textContent = "Nenhum jogo adicionado.";
        return;
    }

    jogos.forEach((jogo) => {
        const nome = typeof jogo === "string"
            ? jogo
            : jogo?.name;

        const imagem = typeof jogo === "object"
            ? imagemSegura(jogo?.imageURL)
            : "";

        if (typeof nome !== "string" || !nome.trim()) {
            return;
        }

        const card = criarElemento(
            "article",
            "game-card"
        );

        if (imagem) {
            const img = document.createElement("img");

            img.src = imagem;
            img.alt = nome;
            img.loading = "lazy";

            img.onerror = () => {
                img.replaceWith(
                    criarElemento(
                        "div",
                        "game-placeholder",
                        "🎮"
                    )
                );
            };

            card.appendChild(img);
        } else {
            card.appendChild(
                criarElemento(
                    "div",
                    "game-placeholder",
                    "🎮"
                )
            );
        }

        card.appendChild(
            criarElemento("p", "", nome)
        );

        container.appendChild(card);
    });
}

function renderizarEmblemas(emblemas) {
    const container = $("#publicBadges");

    if (!container) return;

    container.replaceChildren();

    if (!emblemas.length) {
        container.textContent = "Nenhum emblema selecionado.";
        return;
    }

    const nomes = {
        first_post: "✍️ Primeira publicação",
        explorer: "🧭 Explorador",
        team_player: "🤝 Espírito de equipe",
        game_master: "🏆 Mestre dos jogos",
        creator: "🎨 Criador"
    };

    emblemas.forEach((emblema) => {
        if (typeof emblema !== "string") return;

        const item = criarElemento(
            "span",
            "",
            nomes[emblema] || emblema
        );

        item.style.padding = "10px 13px";
        item.style.background = "var(--surface-2)";
        item.style.border = "1px solid var(--border)";
        item.style.borderRadius = "10px";
        item.style.fontSize = "13px";

        container.appendChild(item);
    });
}

function renderizarPublicacoes(publicacoes, dados) {
    const container = $("#publicPosts");

    if (!container) return;

    container.replaceChildren();

    if (!publicacoes.length) {
        container.appendChild(
            criarElemento(
                "p",
                "empty-message",
                "Nenhuma publicação ainda."
            )
        );

        return;
    }

    [...publicacoes].reverse().forEach((post) => {
        if (!post || typeof post !== "object") return;

        const artigo = criarElemento(
            "article",
            "post-card"
        );

        const autor = criarElemento(
            "div",
            "post-author"
        );

        const foto = imagemSegura(dados.photoURL);

        if (foto) {
            const avatar = document.createElement("img");

            avatar.className = "post-avatar";
            avatar.src = foto;
            avatar.alt = "";
            avatar.loading = "lazy";

            avatar.onerror = () => {
                avatar.replaceWith(
                    criarElemento(
                        "span",
                        "post-avatar-fallback",
                        obterIniciais(
                            dados.name || dados.displayName
                        )
                    )
                );
            };

            autor.appendChild(avatar);
        } else {
            autor.appendChild(
                criarElemento(
                    "span",
                    "post-avatar-fallback",
                    obterIniciais(
                        dados.name || dados.displayName
                    )
                )
            );
        }

        const nome = criarElemento(
            "strong",
            "",
            post.author ||
            dados.name ||
            dados.displayName ||
            "Jogador"
        );

        autor.appendChild(nome);

        const textoPost = criarElemento(
            "p",
            "post-text",
            post.text || ""
        );

        artigo.append(autor, textoPost);

        const imagemURL = imagemSegura(post.imageURL);

        if (imagemURL) {
            const imagem = document.createElement("img");

            imagem.className = "post-image";
            imagem.src = imagemURL;
            imagem.alt = "Imagem da publicação";
            imagem.loading = "lazy";

            artigo.appendChild(imagem);
        }

        container.appendChild(artigo);
    });
}

async function carregarPerfilPublico(uid) {
    const referencia = doc(
        db,
        "publicUsers",
        uid
    );

    const resultado = await getDoc(referencia);

    if (!resultado.exists()) {
        throw new Error("Perfil público não encontrado.");
    }

    const dados = resultado.data();

    const nome = dados.name ||
        dados.displayName ||
        "Jogador";

    texto("#publicName", nome);

    texto(
        "#publicBio",
        dados.bio ||
        "Este jogador ainda não adicionou uma biografia."
    );

    texto(
        "#publicAbout",
        dados.about ||
        "Ainda não adicionou informações."
    );

    const jogos = Array.isArray(dados.favoriteGames)
        ? dados.favoriteGames
        : [];

    const emblemas = Array.isArray(dados.badges)
        ? dados.badges
        : [];

    const publicacoes = Array.isArray(dados.posts)
        ? dados.posts
        : [];

    texto(
        "#publicPostsCount",
        dados.postsCount ?? publicacoes.length
    );

    texto(
        "#publicFriendsCount",
        dados.friendsCount ?? 0
    );

    texto(
        "#publicEventsCount",
        dados.eventsCount ?? 0
    );

    renderizarAvatar(dados);
    renderizarCapa(dados);
    renderizarStatus(dados);
    renderizarJogos(jogos);
    renderizarEmblemas(emblemas);
    renderizarPublicacoes(publicacoes, dados);

    if (
        typeof dados.accentColor === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(dados.accentColor)
    ) {
        document.documentElement.style.setProperty(
            "--accent",
            dados.accentColor
        );
    }

    $("#profileMessage").hidden = true;
    $("#profileContent").hidden = false;

    document.title = `${nome} | Glitch`;
}

function aplicarTema() {
    const tema = localStorage.getItem("tema") || "dark";

    document.body.classList.toggle(
        "light-theme",
        tema === "light"
    );
}

async function configurarAcoesDeSeguranca(user, targetUid) {
    const container = $("#profileSafetyActions");
    const blockButton = $("#blockPlayerBtn");
    const reportButton = $("#reportPlayerBtn");
    const message = $("#safetyActionMessage");

    if (
        !container ||
        !blockButton ||
        !reportButton ||
        !message
    ) {
        return;
    }

    if (user.uid === targetUid) {
        container.hidden = true;
        return;
    }

    container.hidden = false;

    let bloqueado = await usuarioEstaBloqueado(targetUid);

    function atualizarBotaoBloqueio() {
        blockButton.textContent = bloqueado
            ? "Desbloquear jogador"
            : "Bloquear jogador";
    }

    atualizarBotaoBloqueio();

    blockButton.addEventListener("click", async () => {
        if (blockButton.disabled) return;

        const confirmar = window.confirm(
            bloqueado
                ? "Deseja desbloquear este jogador?"
                : "Deseja bloquear este jogador? Ele não poderá continuar conversando com você pelo Glitch."
        );

        if (!confirmar) return;

        blockButton.disabled = true;
        message.textContent = "";

        try {
            if (bloqueado) {
                await desbloquearUsuario(targetUid);

                bloqueado = false;

                message.textContent =
                    "Jogador desbloqueado.";
            } else {
                await bloquearUsuario(targetUid);

                bloqueado = true;

                message.textContent =
                    "Jogador bloqueado.";
            }

            atualizarBotaoBloqueio();

        } catch (error) {
            console.error(
                "Erro ao bloquear/desbloquear:",
                error
            );

            message.textContent =
                "Não foi possível realizar essa ação. Verifique sua conexão e tente novamente.";

        } finally {
            blockButton.disabled = false;
        }
    });

    reportButton.addEventListener("click", async () => {
        if (reportButton.disabled) return;

        const opcao = window.prompt(
            "Escolha o motivo da denúncia:\n\n" +
            "1 - Spam\n" +
            "2 - Comportamento inadequado\n" +
            "3 - Conteúdo impróprio\n" +
            "4 - Perfil falso\n" +
            "5 - Outro"
        );

        if (opcao === null) return;

        const motivos = {
            "1": "spam",
            "2": "harassment",
            "3": "inappropriate_content",
            "4": "impersonation",
            "5": "other"
        };

        const reason = motivos[opcao.trim()];

        if (!reason) {
            window.alert("Escolha uma opção válida.");
            return;
        }

        const details = window.prompt(
            "Se quiser, explique melhor o que aconteceu (máximo de 1000 caracteres):"
        );

        if (details === null) return;

        if (details.length > 1000) {
            window.alert(
                "A descrição deve ter no máximo 1000 caracteres."
            );

            return;
        }

        reportButton.disabled = true;
        message.textContent = "";

        try {
            await denunciarUsuario(
                targetUid,
                reason,
                details.trim()
            );

            message.textContent =
                "Denúncia enviada. Obrigado por ajudar a manter a comunidade segura.";

        } catch (error) {
            console.error(
                "Erro ao denunciar:",
                error
            );

            message.textContent =
                "Não foi possível enviar a denúncia. Tente novamente.";

        } finally {
            reportButton.disabled = false;
        }
    });
}

aplicarTema();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    const parametros = new URLSearchParams(
        window.location.search
    );

    const uid = parametros.get("uid");

    if (!uid || uid === "undefined" || uid === "null") {
        mostrarMensagem(
            "Não foi informado qual perfil deseja visualizar."
        );

        return;
    }

    try {
        await carregarPerfilPublico(uid);

        await configurarAcoesDeSeguranca(
            user,
            uid
        );

    } catch (erro) {
        console.error(
            "Erro ao carregar perfil público:",
            erro
        );

        mostrarMensagem(
            "Não foi possível carregar esse perfil. Verifique se o jogador possui um perfil público ou se você tem permissão para visualizá-lo."
        );
    }
});