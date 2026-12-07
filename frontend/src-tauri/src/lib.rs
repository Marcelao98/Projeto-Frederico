//! Casca desktop do Freddy: abre o painel (React) numa janela e liga o
//! backend sozinho, sem terminal.
//!
//! No app instalado, o painel é servido em http://localhost:PORTA em vez do
//! endereço interno do Tauri (tauri://localhost). O player embutido do
//! YouTube recusa tocar em página sem uma origem web normal; em localhost ele
//! toca igual no navegador e no modo de desenvolvimento.
//!
//! O backend (TypeScript, montado pelo workflow app.yml) vem junto: o
//! "sidecar" `freddy-backend` é o Node, e o código do Freddy vai nos recursos
//! do app (`backend/freddy.mjs`, com as bibliotecas e o acervo do lado). Se já
//! tem um Freddy respondendo na porta (freddy.sh), o app só usa ele. O backend
//! recebe o pid do app em FREDDY_PAI e desliga sozinho se o app fechar ou
//! cair; ao sair, o app ainda manda desligar.

use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;

use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

/// Porta local do painel no app instalado. Fixa: o localStorage (temas,
/// playlists salvas) é guardado por endereço, então mudar a porta "esquece" tudo.
const PORTA: u16 = 47_823;
/// Porta do backend (backend/src/config.ts, PORTA_PADRAO).
const PORTA_DO_FREDDY: u16 = 47_824;

/// O backend que o app ligou (None se já estava ligado por outro jeito).
struct Backend(Mutex<Option<CommandChild>>);

fn freddy_ja_ligado() -> bool {
    let endereco = SocketAddr::from(([127, 0, 0, 1], PORTA_DO_FREDDY));
    TcpStream::connect_timeout(&endereco, Duration::from_millis(400)).is_ok()
}

/// Onde está o código do Freddy dentro do app instalado.
fn codigo_do_backend(app: &AppHandle) -> Option<String> {
    let caminho = app.path().resolve("backend/freddy.mjs", BaseDirectory::Resource).ok()?;
    if !caminho.exists() {
        return None;
    }
    let texto = caminho.to_string_lossy().into_owned();
    // No Windows o caminho vem no formato longo (\\?\C:\...), que o Node não
    // aceita como programa pra rodar.
    Some(texto.strip_prefix(r"\\?\").map(str::to_owned).unwrap_or(texto))
}

/// Liga o backend; devolve se conseguiu (aí o painel espera ele acordar).
fn ligar_backend(app: &AppHandle) -> bool {
    let Some(codigo) = codigo_do_backend(app) else {
        eprintln!("Freddy: o código do backend não veio no app");
        return false;
    };
    let mut comando = match app.shell().sidecar("freddy-backend") {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Freddy: backend não encontrado no app ({e})");
            return false;
        }
    };
    // O FFmpeg que vem junto (Windows) mora do lado do executável do app.
    if let Some(pasta) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(|p| p.to_path_buf())) {
        let mut caminhos = vec![pasta];
        if let Some(path) = std::env::var_os("PATH") {
            caminhos.extend(std::env::split_paths(&path));
        }
        if let Ok(path) = std::env::join_paths(caminhos) {
            comando = comando.env("PATH", path);
        }
    }
    // Sem terminal: o que o Freddy escreveria vai pro freddy.log na pasta do mestre.
    comando = comando.args([codigo.as_str(), "--log", "padrao"]);
    comando = comando.env("FREDDY_PAI", std::process::id().to_string());
    match comando.spawn() {
        Ok((mut saida, filho)) => {
            app.manage(Backend(Mutex::new(Some(filho))));
            // O backend escreve no freddy.log; aqui só esvazia o cano.
            tauri::async_runtime::spawn(async move {
                while let Some(evento) = saida.recv().await {
                    if let CommandEvent::Terminated(fim) = evento {
                        eprintln!("Freddy: o backend saiu ({:?})", fim.code);
                    }
                }
            });
            true
        }
        Err(e) => {
            eprintln!("Freddy: não consegui ligar o backend ({e})");
            false
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut app = tauri::Builder::default().plugin(tauri_plugin_shell::init());
    // Em desenvolvimento o Vite já serve em http://localhost:5173 (devUrl).
    if !cfg!(debug_assertions) {
        app = app.plugin(tauri_plugin_localhost::Builder::new(PORTA).build());
    }
    app.setup(|app| {
        // Em desenvolvimento, quem liga o backend é você (freddy.sh).
        let ligou = !cfg!(debug_assertions) && !freddy_ja_ligado() && ligar_backend(app.handle());
        // ?freddy=ligando: o painel espera o backend acordar (leva um
        // instante pra abrir) em vez de cair no navegador.
        let url = if cfg!(debug_assertions) {
            WebviewUrl::App("index.html".into())
        } else {
            let espera = if ligou { "/?freddy=ligando" } else { "" };
            WebviewUrl::External(format!("http://localhost:{PORTA}{espera}").parse().expect("url local"))
        };
        WebviewWindowBuilder::new(app, "main", url)
            .title("Freddy")
            .inner_size(1280.0, 820.0)
            .min_inner_size(380.0, 600.0)
            .center()
            .build()?;
        Ok(())
    })
    .build(tauri::generate_context!())
    .expect("erro ao abrir o Freddy")
    .run(|app, evento| {
        if let RunEvent::Exit = evento {
            if let Some(backend) = app.try_state::<Backend>() {
                if let Some(filho) = backend.0.lock().ok().and_then(|mut f| f.take()) {
                    let _ = filho.kill();
                }
            }
        }
    });
}
