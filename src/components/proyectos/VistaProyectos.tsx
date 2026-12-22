"use client";

import { createContext, useContext, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DeleteOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { Alert, Drawer, Modal } from "antd";
import { proyectoApi } from "@/lib/api/proyectoClient";
import { leerChat, pedirChatNuevo, puedeVerChat, resumenChat, suscribirChat, VOLVER_A_CONSOLA, type ResumenChat } from "@/lib/obrix/cliente/chatGuardado";
import "./proyectos.css";

export interface ProyectoDelPanel {
  id: string;
  clave: string;
  titulo: string;
  detalle: string;
  grupo: string;
}

const ContextoNuevo = createContext<() => void>(() => {});
/** Empieza un proyecto nuevo; si hay un chat sin terminar, pregunta antes. */
export const useNuevoProyecto = () => useContext(ContextoNuevo);

/** Con pocos proyectos alcanza con mirar la lista. */
const MINIMO_PARA_BUSCAR = 6;
const sinAcentos = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** El chat en curso de este usuario (null si todavía no escribió nada). */
function useChatEnCurso(usuario: string | null): ResumenChat | null {
  const texto = useSyncExternalStore(suscribirChat, resumenChat, () => null);
  return useMemo(() => {
    const chat = texto ? (JSON.parse(texto) as ResumenChat) : null;
    return chat && puedeVerChat(chat.de, usuario) ? chat : null;
  }, [texto, usuario]);
}

export default function VistaProyectos({ usuario, proyectos, children }: { usuario: string | null; proyectos: ProyectoDelPanel[]; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const chat = useChatEnCurso(usuario);
  const [abierto, setAbierto] = useState(true); // columna en escritorio
  const [cajon, setCajon] = useState(false); // cajón en celular
  const [preguntar, setPreguntar] = useState(false);
  const [aBorrar, setABorrar] = useState<ProyectoDelPanel | null>(null);
  const [borrando, setBorrando] = useState(false);
  const enviado = useRef(false); // dos clics seguidos: un solo envío
  const [errorAlBorrar, setErrorAlBorrar] = useState("");
  const [borrados, setBorrados] = useState<string[]>([]); // salen de la lista sin esperar al servidor

  const visibles = useMemo(() => proyectos.filter((p) => !borrados.includes(p.id)), [proyectos, borrados]);
  const sinGuardar = chat && !proyectos.some((p) => p.clave === chat.clave) ? chat : null;

  function empezar() {
    setPreguntar(false);
    setCajon(false);
    pedirChatNuevo();
    router.push(VOLVER_A_CONSOLA);
  }
  const nuevo = () => (sinGuardar ? setPreguntar(true) : empezar());

  function preguntarBorrar(p: ProyectoDelPanel) {
    setErrorAlBorrar("");
    setABorrar(p);
  }
  async function borrar() {
    if (!aBorrar || enviado.current) return;
    enviado.current = true;
    setBorrando(true);
    setErrorAlBorrar("");
    const r = await proyectoApi.borrar(aBorrar.id);
    enviado.current = false;
    setBorrando(false);
    // 404: ya no estaba (por ejemplo, se borró desde otra pestaña)
    if (!r.ok && r.status !== 404) return setErrorAlBorrar(r.error);
    // Si es el del chat en curso, el chat se vacía: si no, al cambiar se volvería a guardar
    if (leerChat()?.clave === aBorrar.clave) pedirChatNuevo();
    setBorrados((ids) => [...ids, aBorrar.id]);
    setABorrar(null);
    if (pathname === `${VOLVER_A_CONSOLA}/${aBorrar.id}`) router.replace(VOLVER_A_CONSOLA);
    router.refresh();
  }

  const panel = (
    <Panel proyectos={visibles} chat={chat} sinGuardar={sinGuardar} pathname={pathname} alNuevo={nuevo} alElegir={() => setCajon(false)} alBorrar={preguntarBorrar} />
  );

  return (
    <ContextoNuevo.Provider value={nuevo}>
      <div className="proy" data-abierto={abierto}>
        <aside className="proy-panel" aria-label="Proyectos">
          <div className="proy-panel-titulo">
            <span>Proyectos</span>
            <button type="button" className="proy-icono" aria-label="Ocultar el panel" title="Ocultar el panel" onClick={() => setAbierto(false)}>
              <MenuFoldOutlined />
            </button>
          </div>
          {panel}
        </aside>

        <div className="proy-principal">
          <div className="proy-barra">
            <button type="button" className="proy-icono proy-solo-escritorio" aria-label="Mostrar el panel" title="Mostrar el panel" onClick={() => setAbierto(true)}>
              <MenuUnfoldOutlined />
            </button>
            <button type="button" className="proy-boton proy-solo-celular" aria-haspopup="dialog" onClick={() => setCajon(true)}>
              <UnorderedListOutlined /> Proyectos
            </button>
            <button type="button" className="proy-boton" onClick={nuevo}>
              <PlusOutlined /> Nuevo
            </button>
          </div>
          <div className="proy-contenido">{children}</div>
        </div>
      </div>

      <Drawer title="Proyectos" placement="left" width="min(320px, 86vw)" open={cajon} onClose={() => setCajon(false)} styles={{ body: { padding: 0 } }}>
        <div className="proy-cajon">{panel}</div>
      </Drawer>
      <Modal title="Tenés un chat sin terminar" open={preguntar} onOk={empezar} onCancel={() => setPreguntar(false)} okText="Empezar otro" cancelText="Cancelar">
        <p>Si empezás otro proyecto, se pierde «{sinGuardar?.titulo}». Se guardan solos los que llegan a una recomendación.</p>
      </Modal>
      <Modal
        title="¿Borrar este proyecto?"
        open={!!aBorrar}
        onOk={borrar}
        onCancel={() => !borrando && setABorrar(null)}
        okText="Borrar"
        cancelText="Cancelar"
        confirmLoading={borrando}
        okButtonProps={{ danger: true }}
        cancelButtonProps={{ disabled: borrando }}
      >
        <p>Vas a borrar «{aBorrar?.titulo}». No se puede deshacer.</p>
        <p>Si hiciste pedidos desde este proyecto, los seguís viendo en Mis pedidos.</p>
        {errorAlBorrar && <Alert type="error" showIcon role="alert" message="No se pudo borrar el proyecto." description={errorAlBorrar} />}
      </Modal>
    </ContextoNuevo.Provider>
  );
}

interface PanelProps {
  proyectos: ProyectoDelPanel[];
  chat: ResumenChat | null;
  sinGuardar: ResumenChat | null;
  pathname: string;
  alNuevo: () => void;
  alElegir: () => void;
  alBorrar: (p: ProyectoDelPanel) => void;
}

function Panel({ proyectos, chat, sinGuardar, pathname, alNuevo, alElegir, alBorrar }: PanelProps) {
  const [busqueda, setBusqueda] = useState("");
  const grupos = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    const m = new Map<string, ProyectoDelPanel[]>();
    for (const p of proyectos) {
      if (q && !sinAcentos(`${p.titulo} ${p.detalle}`).includes(q)) continue;
      m.set(p.grupo, [...(m.get(p.grupo) ?? []), p]);
    }
    return [...m];
  }, [proyectos, busqueda]);

  /** El proyecto del chat en curso se abre en el chat, donde se puede seguir; los demás, como quedaron guardados. */
  const destino = (p: ProyectoDelPanel) => (p.clave === chat?.clave ? VOLVER_A_CONSOLA : `${VOLVER_A_CONSOLA}/${p.id}`);
  const actual = (href: string) => (pathname === href ? ("page" as const) : undefined);

  return (
    <>
      <div className="proy-acciones">
        <button type="button" className="proy-nuevo" onClick={alNuevo}>
          <PlusOutlined /> Nuevo proyecto
        </button>
        {proyectos.length >= MINIMO_PARA_BUSCAR && (
          <input type="search" aria-label="Buscar en tus proyectos" placeholder="Buscar en tus proyectos" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        )}
      </div>
      <nav className="proy-lista" aria-label="Historial de proyectos">
        {sinGuardar && (
          <section>
            <h2>En curso</h2>
            <Link href={VOLVER_A_CONSOLA} className="proy-item" aria-current={actual(VOLVER_A_CONSOLA)} onClick={alElegir} title={sinGuardar.titulo}>
              <span>{sinGuardar.titulo}</span>
              <small>Sin recomendación todavía</small>
            </Link>
          </section>
        )}
        {grupos.map(([grupo, lista]) => (
          <section key={grupo}>
            <h2>{grupo}</h2>
            <ul>
              {lista.map((p) => (
                <li key={p.id} className="proy-fila">
                  <Link href={destino(p)} className="proy-item" aria-current={actual(destino(p))} onClick={alElegir} title={p.titulo}>
                    <span>{p.titulo}</span>
                    <small>{p.detalle}</small>
                  </Link>
                  <button type="button" className="proy-icono" aria-label={`Borrar el proyecto «${p.titulo}»`} title="Borrar" aria-haspopup="dialog" onClick={() => alBorrar(p)}>
                    <DeleteOutlined />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!grupos.length && (busqueda.trim() ? <p>No hay proyectos con «{busqueda.trim()}».</p> : !sinGuardar && <p>Acá van a quedar tus proyectos cuando tengan una recomendación.</p>)}
      </nav>
    </>
  );
}
