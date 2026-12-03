import { Link } from "@tanstack/react-router";
import { Logo } from "./logo";
import { Button } from "./ui/button";

function Shell({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-5">
      <div className="w-full max-w-md space-y-6">
        <Logo />
        <div className="ticket rounded-3xl border bg-card p-6 shadow-elegant">
          <h1 className="font-display text-3xl font-extrabold">{title}</h1>
          <p className="mt-2 text-muted-foreground">{text}</p>
          <div className="mt-5 flex gap-2">{children}</div>
        </div>
      </div>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <Shell title="Page introuvable" text="Ce lien n'existe pas ou a été déplacé. Vérifiez l'adresse ou revenez à l'accueil.">
      <Button asChild className="flex-1"><Link to="/">Retour à l'accueil</Link></Button>
    </Shell>
  );
}

export function ErrorPage() {
  return (
    <Shell title="Un problème est survenu" text="L'écran n'a pas pu s'afficher. Vos données locales sont conservées : rechargez la page.">
      <Button className="flex-1" onClick={() => window.location.reload()}>Recharger la page</Button>
      <Button asChild variant="outline"><Link to="/">Accueil</Link></Button>
    </Shell>
  );
}
