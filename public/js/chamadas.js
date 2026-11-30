import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    collection,
    doc,
    setDoc,
    updateDoc,
    addDoc,
    onSnapshot,
    query,
    where,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

let auth;
let db;
let getConversaAtiva;

let pc = null;
let chamadaAtual = null;
let dadosChamada = null;
let fluxoLocal = null;
let fluxoRemoto = null;
let fluxoTela = null;

let unsubscribeIncoming = null;
let unsubscribeCall = null;
let unsubscribeCandidates = null;

let microfoneLigado = true;
let cameraLigada = true;
let compartilhandoTela = false;
let inicializado = false;
let encerrando = false;

const ICE_SERVERS = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ]
};

const el = id => document.getElementById(id);

const callOverlay = el("callOverlay");
const incomingOverlay = el("incomingCallOverlay");

const callTitle = el("callTitle");
const callStatus = el("callStatus");
const remoteVideo = el("remoteVideo");
const remoteScreenVideo = el("remoteScreenVideo");
const localVideo = el("localVideo");
const remoteAudio = el("remoteAudio");

const callAvatarPhoto = el("callAvatarPhoto");
const callAvatarFallback = el("callAvatarFallback");
const callParticipantName = el("callParticipantName");
const callCameraStatus = el("callCameraStatus");

const audioCallBtn = el("audioCallBtn");
const videoCallBtn = el("videoCallBtn");
const acceptCallBtn = el("acceptCallBtn");
const rejectCallBtn = el("rejectCallBtn");
const endCallBtn = el("endCallBtn");
const toggleMicrophoneBtn = el("toggleMicrophoneBtn");
const toggleCameraBtn = el("toggleCameraBtn");
const shareScreenBtn = el("shareScreenBtn");

function mostrar(elemento) {
    if (elemento) elemento.hidden = false;
}

function esconder(elemento) {
    if (elemento) elemento.hidden = true;
}

function definirStatus(texto) {
    if (callStatus) callStatus.textContent = texto;
}

function obterNome() {
    return dadosChamada?.participantName || "Jogador";
}

function obterIdUsuario() {
    return auth.currentUser?.uid;
}

function atualizarAvatar(nome, foto = "") {
    if (callParticipantName) {
        callParticipantName.textContent = nome;
    }

    if (callAvatarPhoto) {
        if (foto) {
            callAvatarPhoto.src = foto;
            callAvatarPhoto.hidden = false;
        } else {
            callAvatarPhoto.hidden = true;
        }
    }

    if (callAvatarFallback) {
        callAvatarFallback.textContent =
            nome.trim().charAt(0).toUpperCase() || "J";
        callAvatarFallback.hidden = !!foto;
    }
}

function limparMidia() {
    [fluxoLocal, fluxoRemoto, fluxoTela].forEach(stream => {
        stream?.getTracks().forEach(track => track.stop());
    });

    fluxoLocal = null;
    fluxoRemoto = null;
    fluxoTela = null;

    if (localVideo) localVideo.srcObject = null;
    if (remoteVideo) remoteVideo.srcObject = null;
    if (remoteScreenVideo) remoteScreenVideo.srcObject = null;
    if (remoteAudio) remoteAudio.srcObject = null;

    microfoneLigado = true;
    cameraLigada = true;
    compartilhandoTela = false;
}

function limparConexao() {
    if (unsubscribeCall) {
        unsubscribeCall();
        unsubscribeCall = null;
    }

    if (unsubscribeCandidates) {
        unsubscribeCandidates();
        unsubscribeCandidates = null;
    }

    if (pc) {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.close();
        pc = null;
    }

    limparMidia();

    chamadaAtual = null;
    dadosChamada = null;
    encerrando = false;

    esconder(callOverlay);
    esconder(incomingOverlay);
}

function caminhoChamada(id) {
    return doc(db, "calls", id);
}

function obterCaminhoCandidatos() {
    if (!chamadaAtual) return null;

    const minhaColecao = chamadaAtual.isCaller
        ? "callerCandidates"
        : "receiverCandidates";

    return collection(
        db,
        "calls",
        chamadaAtual.id,
        minhaColecao
    );
}

function obterColecaoRemota() {
    return chamadaAtual.isCaller
        ? "receiverCandidates"
        : "callerCandidates";
}

function criarConexao(tipo) {
    pc = new RTCPeerConnection(ICE_SERVERS);

    pc.addTransceiver("audio", {
        direction: "sendrecv"
    });

    pc.addTransceiver("video", {
        direction: tipo === "video" ? "sendrecv" : "inactive"
    });

    pc.addTransceiver("video", {
        direction: tipo === "video" ? "sendrecv" : "inactive"
    });

    const audioSender = pc.getTransceivers()[0].sender;
    const cameraSender = pc.getTransceivers()[1].sender;

    const screenSender = pc.getTransceivers()[2].sender;

    pc.onicecandidate = async event => {
        if (!event.candidate || !chamadaAtual) return;

        try {
            await addDoc(obterCaminhoCandidatos(), {
                candidate: event.candidate.toJSON(),
                createdAt: serverTimestamp()
            });
        } catch (error) {
            console.error("Erro ao enviar candidato ICE:", error);
        }
    };

    pc.ontrack = event => {
        const indice = pc.getTransceivers().indexOf(
            event.transceiver
        );

        const stream = event.streams[0] ||
            new MediaStream([event.track]);

        if (indice === 0) {
            if (remoteAudio) {
                remoteAudio.srcObject = stream;
                remoteAudio.play().catch(() => {});
            }
        }

        if (indice === 1) {
            if (remoteVideo) {
                remoteVideo.srcObject = stream;
                remoteVideo.play().catch(() => {});
            }
        }

        if (indice === 2) {
            if (remoteScreenVideo) {
                remoteScreenVideo.srcObject = stream;
                remoteScreenVideo.play().catch(() => {});
            }
        }
    };

    pc.onconnectionstatechange = () => {
        if (!pc) return;

        if (pc.connectionState === "connected") {
            definirStatus("Conectado");
        }

        if (
            pc.connectionState === "disconnected" ||
            pc.connectionState === "failed"
        ) {
            definirStatus("Conexão interrompida");
        }

        if (pc.connectionState === "closed") {
            definirStatus("Chamada encerrada");
        }
    };

    return {
        audioSender,
        cameraSender,
        screenSender
    };
}

async function solicitarMidia(tipo) {
    if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
            "Seu navegador não permite acessar microfone e câmera neste endereço."
        );
    }

    fluxoLocal = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: tipo === "video"
            ? { facingMode: "user" }
            : false
    });

    if (localVideo && tipo === "video") {
        localVideo.srcObject = fluxoLocal;
        localVideo.muted = true;
        localVideo.play().catch(() => {});
    }

    return fluxoLocal;
}

async function configurarMidia(tipo) {
    await solicitarMidia(tipo);

    const senders = criarConexao(tipo);

    const audioTrack = fluxoLocal.getAudioTracks()[0];

    if (audioTrack) {
        await senders.audioSender.replaceTrack(audioTrack);
    }

    if (tipo === "video") {
        const videoTrack = fluxoLocal.getVideoTracks()[0];

        if (videoTrack) {
            await senders.cameraSender.replaceTrack(videoTrack);
        }
    }

    return senders;
}

function ouvirCandidatosRemotos() {
    const candidatos = collection(
        db,
        "calls",
        chamadaAtual.id,
        obterColecaoRemota()
    );

    const candidatosPendentes = [];

    unsubscribeCandidates = onSnapshot(
        candidatos,
        snapshot => {
            snapshot.docChanges().forEach(change => {
                if (change.type !== "added") return;

                const data = change.doc.data();

                if (!data.candidate || !pc) return;

                const candidato = new RTCIceCandidate(
                    data.candidate
                );

                if (pc.remoteDescription) {
                    pc.addIceCandidate(candidato).catch(error => {
                        console.error("Erro ao receber ICE:", error);
                    });
                } else {
                    candidatosPendentes.push(candidato);
                }
            });

            if (pc?.remoteDescription) {
                while (candidatosPendentes.length) {
                    const candidato = candidatosPendentes.shift();

                    pc.addIceCandidate(candidato).catch(error => {
                        console.error("Erro ao aplicar ICE:", error);
                    });
                }
            }
        },
        error => console.error("Erro nos candidatos remotos:", error)
    );

    return candidatosPendentes;
}

async function aplicarCandidatosPendentes(pendentes) {
    while (pendentes.length && pc?.remoteDescription) {
        const candidato = pendentes.shift();

        await pc.addIceCandidate(candidato);
    }
}

function ouvirDocumentoChamada() {
    unsubscribeCall = onSnapshot(
        caminhoChamada(chamadaAtual.id),
        snapshot => {
            if (!snapshot.exists()) {
                limparConexao();
                return;
            }

            const data = snapshot.data();

            if (
                data.status === "rejected" ||
                data.status === "ended"
            ) {
                definirStatus(
                    data.status === "rejected"
                        ? "Chamada recusada"
                        : "Chamada encerrada"
                );

                limparConexao();
            }
        },
        error => {
            console.error("Erro ao acompanhar chamada:", error);
        }
    );
}

async function iniciarChamada(tipo) {
    if (!auth.currentUser || chamadaAtual) return;

    const conversa = getConversaAtiva?.();

    if (!conversa?.id || !conversa?.participantId) {
        alert("Abra uma conversa antes de iniciar uma chamada.");
        return;
    }

    const nome = conversa.participantName || "Jogador";

    try {
        definirStatus("Solicitando acesso ao microfone...");
        mostrar(callOverlay);

        callTitle.textContent =
            tipo === "video" ? "Chamada de vídeo" : "Chamada de áudio";

        atualizarAvatar(nome);

        const senders = await configurarMidia(tipo);

        definirStatus("Chamando...");

        const callRef = doc(collection(db, "calls"));

        chamadaAtual = {
            id: callRef.id,
            isCaller: true,
            tipo
        };

        dadosChamada = {
            participantName: nome,
            participantId: conversa.participantId
        };

        ouvirDocumentoChamada();

        const offer = await pc.createOffer();

        await pc.setLocalDescription(offer);

        await setDoc(callRef, {
            callerId: auth.currentUser.uid,
            receiverId: conversa.participantId,
            conversationId: conversa.id,
            type: tipo,
            status: "ringing",
            offer: {
                type: offer.type,
                sdp: offer.sdp
            },
            answer: null,
            createdAt: serverTimestamp()
        });

        ouvirCandidatosRemotos();
    } catch (error) {
        console.error("Erro ao iniciar chamada:", error);

        alert(
            "Não foi possível iniciar a chamada. Verifique as permissões de áudio e vídeo."
        );

        limparConexao();
    }
}

function ouvirChamadasRecebidas() {
    if (!auth.currentUser || unsubscribeIncoming) return;

    const chamadas = queryChamadasRecebidas();

    unsubscribeIncoming = onSnapshot(
        chamadas,
        snapshot => {
            if (chamadaAtual) return;

            const chamada = snapshot.docs.find(item =>
                item.data().status === "ringing"
            );

            if (!chamada) return;

            const data = chamada.data();

            chamadaAtual = {
                id: chamada.id,
                isCaller: false,
                tipo: data.type
            };

            dadosChamada = {
                participantName: "Jogador",
                participantId: data.callerId,
                conversationId: data.conversationId,
                offer: data.offer
            };

            mostrar(incomingOverlay);

            el("incomingCallerName").textContent = "Jogador";
            el("incomingCallType").textContent =
                data.type === "video"
                    ? "Chamada de vídeo recebida"
                    : "Chamada de áudio recebida";
        },
        error => {
            console.error("Erro ao receber chamadas:", error);
        }
    );
}

function queryChamadasRecebidas() {
    return query(
        collection(db, "calls"),
        where("receiverId", "==", auth.currentUser.uid),
        where("status", "==", "ringing")
    );
}

async function aceitarChamada() {
    if (!chamadaAtual || !dadosChamada) return;

    const id = chamadaAtual.id;
    const data = dadosChamada;

    try {
        esconder(incomingOverlay);
        mostrar(callOverlay);

        callTitle.textContent =
            data.tipo === "video"
                ? "Chamada de vídeo"
                : "Chamada de áudio";

        atualizarAvatar(data.participantName);

        definirStatus("Conectando...");

        const pendentes = [];

        const senders = await configurarMidia(
            chamadaAtual.tipo
        );

        ouvirCandidatosRemotos();

        await pc.setRemoteDescription(
            new RTCSessionDescription(data.offer)
        );

        const answer = await pc.createAnswer();

        await pc.setLocalDescription(answer);

        await updateDoc(caminhoChamada(id), {
            status: "accepted",
            answer: {
                type: answer.type,
                sdp: answer.sdp
            }
        });

        await aplicarCandidatosPendentes(pendentes);

        ouvirDocumentoChamada();

        definirStatus("Conectando...");
    } catch (error) {
        console.error("Erro ao aceitar chamada:", error);

        alert(
            "Não foi possível aceitar a chamada. Verifique as permissões do navegador."
        );

        limparConexao();
    }
}

async function recusarChamada() {
    if (!chamadaAtual) return;

    try {
        await updateDoc(caminhoChamada(chamadaAtual.id), {
            status: "rejected",
            answer: null
        });
    } catch (error) {
        console.error("Erro ao recusar chamada:", error);
    }

    limparConexao();
}

async function encerrarChamada() {
    if (!chamadaAtual || encerrando) return;

    encerrando = true;

    try {
        await updateDoc(caminhoChamada(chamadaAtual.id), {
            status: "ended"
        });
    } catch (error) {
        console.error("Erro ao encerrar chamada:", error);
    }

    limparConexao();
}

function alternarMicrofone() {
    if (!fluxoLocal) return;

    microfoneLigado = !microfoneLigado;

    fluxoLocal.getAudioTracks().forEach(track => {
        track.enabled = microfoneLigado;
    });

    toggleMicrophoneBtn.textContent =
        microfoneLigado ? "Desativar microfone" : "Ativar microfone";
}

function alternarCamera() {
    if (!fluxoLocal) return;

    const tracks = fluxoLocal.getVideoTracks();

    if (!tracks.length) return;

    cameraLigada = !cameraLigada;

    tracks.forEach(track => {
        track.enabled = cameraLigada;
    });

    toggleCameraBtn.textContent =
        cameraLigada ? "Desativar câmera" : "Ativar câmera";

    if (callCameraStatus) {
        callCameraStatus.textContent =
            cameraLigada ? "Câmera ligada" : "Câmera desligada";
    }
}

async function alternarCompartilhamento() {
    if (!pc || chamadaAtual?.tipo !== "video") return;

    const screenSender = pc.getTransceivers()[2]?.sender;

    if (!screenSender) return;

    try {
        if (!compartilhandoTela) {
            fluxoTela = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false
            });

            const track = fluxoTela.getVideoTracks()[0];

            if (!track) return;

            await screenSender.replaceTrack(track);

            if (remoteScreenVideo) {
                remoteScreenVideo.hidden = false;
            }

            track.onended = () => {
                pararCompartilhamento();
            };

            compartilhandoTela = true;
            shareScreenBtn.textContent = "Parar compartilhamento";
        } else {
            await pararCompartilhamento();
        }
    } catch (error) {
        console.error("Erro ao compartilhar tela:", error);
    }
}

async function pararCompartilhamento() {
    if (!pc) return;

    const screenSender = pc.getTransceivers()[2]?.sender;

    if (screenSender) {
        await screenSender.replaceTrack(null);
    }

    fluxoTela?.getTracks().forEach(track => track.stop());
    fluxoTela = null;

    compartilhandoTela = false;

    if (remoteScreenVideo) {
        remoteScreenVideo.hidden = true;
        remoteScreenVideo.srcObject = null;
    }

    if (shareScreenBtn) {
        shareScreenBtn.textContent = "Compartilhar tela";
    }
}

export function inicializarChamadas(config) {
    if (inicializado) return;

    auth = config.auth;
    db = config.db;
    getConversaAtiva = config.getConversaAtiva;

    if (!auth || !db || !getConversaAtiva) {
        console.error("Configuração de chamadas incompleta.");
        return;
    }

    inicializado = true;

    audioCallBtn?.addEventListener("click", () => {
        iniciarChamada("audio");
    });

    videoCallBtn?.addEventListener("click", () => {
        iniciarChamada("video");
    });

    acceptCallBtn?.addEventListener("click", aceitarChamada);
    rejectCallBtn?.addEventListener("click", recusarChamada);
    endCallBtn?.addEventListener("click", encerrarChamada);

    toggleMicrophoneBtn?.addEventListener(
        "click",
        alternarMicrofone
    );

    toggleCameraBtn?.addEventListener(
        "click",
        alternarCamera
    );

    shareScreenBtn?.addEventListener(
        "click",
        alternarCompartilhamento
    );

    onAuthStateChanged(auth, user => {
        if (unsubscribeIncoming) {
            unsubscribeIncoming();
            unsubscribeIncoming = null;
        }

        if (!user) {
            limparConexao();
            return;
        }

        ouvirChamadasRecebidas();
    });
}