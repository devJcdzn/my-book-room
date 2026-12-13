import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useMatchRoute,
} from "@tanstack/react-router";
import styles from "~/styles.css?url";

const APP_DOWNLOAD_URL = "https://www.nooklyapp.site/";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", content: "#F6EFE5" },
      { title: "Nookly · Cantinhos de leitura em 3D" },
      {
        name: "description",
        content:
          "Explore salas 3D e bibliotecas personalizadas compartilhadas por leitores do Nookly.",
      },
    ],
    links: [
      { rel: "stylesheet", href: styles },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&display=swap",
      },
    ],
  }),
  component: Root,
  notFoundComponent: () => (
    <main className="page-shell centered-state">
      <div className="state-card apple-state-card">
        <span className="apple-eyebrow">Página indisponível</span>
        <h1>Este cantinho não existe por aqui</h1>
        <p>
          Explore as salas da comunidade ou visite a sala demonstrativa oficial
          do Nookly.
        </p>
        <div className="state-actions">
          <Link to="/" className="btn btn-primary">
            Explorar cantinhos
          </Link>
          <Link
            to="/$handle"
            params={{ handle: "@nookly" }}
            className="btn btn-secondary"
          >
            Ver sala demo
          </Link>
        </div>
      </div>
    </main>
  ),
  errorComponent: () => (
    <main className="page-shell centered-state">
      <div className="state-card apple-state-card">
        <span className="apple-eyebrow">Algo saiu do esperado</span>
        <h1>Não foi possível abrir esta página</h1>
        <p>Recarregue ou volte para a galeria de cantinhos do Nookly.</p>
        <div className="state-actions">
          <Link to="/" className="btn btn-primary">
            Voltar ao início
          </Link>
        </div>
      </div>
    </main>
  ),
});

function Root() {
  const match = useMatchRoute();
  const isImmersiveRoom =
    Boolean(match({ to: "/$handle", fuzzy: false })) ||
    Boolean(match({ to: "/share/$code", fuzzy: false }));

  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body className={isImmersiveRoom ? "is-immersive-body" : ""}>
        {!isImmersiveRoom ? (
          <header className="apple-nav">
            <div className="apple-nav-inner">
              <Link to="/" className="apple-brand" aria-label="Nookly início">
                <span className="apple-brand-word">nookly</span>
              </Link>

              <nav className="apple-nav-links" aria-label="Principal">
                <Link
                  to="/"
                  className="apple-nav-item"
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "apple-nav-item is-active" }}
                >
                  Explorar
                </Link>
                <Link
                  to="/$handle"
                  params={{ handle: "@nookly" }}
                  className="apple-nav-item"
                  activeProps={{ className: "apple-nav-item is-active" }}
                >
                  Sala demo
                </Link>
                <a
                  href={APP_DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="apple-nav-cta"
                >
                  Obter o app
                </a>
              </nav>
            </div>
          </header>
        ) : null}

        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
