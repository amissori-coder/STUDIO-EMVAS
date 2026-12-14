import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/guards";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { TaskForm } from "@/modules/attivita/TaskForm";
import { creaTask } from "@/modules/attivita/actions";
import { caricaOpzioniForm } from "@/modules/attivita/opzioni";
import { PRIORITA_TASK } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { emailVisibile } from "@/modules/email/visibilita";
import { addDays } from "date-fns";
import { formatDate, toDateInputValue, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Nuova attività" };

function str(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function NuovaAttivitaPage(props: PageProps<"/attivita/nuova">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  // «Crea attività» da un'email: titolo, cliente e descrizione partono dall'email, che resterà collegata all'attività
  const emailId = str(sp.email);
  const email = emailId
    ? await prisma.emailMessage.findFirst({
        where: { AND: [{ id: emailId }, emailVisibile(user.id)] },
        select: { id: true, subject: true, snippet: true, fromAddr: true, fromName: true, receivedAt: true, clientId: true, taskId: true },
      })
    : null;
  const clienteId = str(sp.cliente) || email?.clientId || "";
  const { clienti, utenti, templates } = await caricaOpzioniForm({ includiClienteId: clienteId || null });

  const priorita = str(sp.priorita);
  // «Avvia per un cliente» da un percorso su misura: il titolo è il nome del percorso e, se non è indicata,
  // la data per chiuderlo è tra trenta giorni (si cambia nel modulo)
  const percorso = templates.find((t) => t.id === str(sp.template) && t.percorso) ?? null;
  const scadenza = str(sp.scadenza) || (percorso ? toDateInputValue(addDays(new Date(), 30)) : "");
  const valori = {
    titolo: (str(sp.titolo) || percorso?.nome || email?.subject.replace(/^((re|r|fwd?|i|inoltro)\s*:\s*)+/i, "") || "").slice(0, 200),
    descrizione: (
      str(sp.descrizione) ||
      (email ? `Dall'email di ${email.fromName || email.fromAddr} del ${formatDate(email.receivedAt)}${email.snippet ? `:\n«${truncate(email.snippet, 300)}»` : "."}` : "")
    ).slice(0, 5000),
    clientId: clienti.some((c) => c.id === clienteId) ? clienteId : "",
    scadenza: /^\d{4}-\d{2}-\d{2}$/.test(scadenza) ? scadenza : "",
    priorita: priorita in PRIORITA_TASK ? priorita : "MEDIA",
    assigneeId: utenti.some((u) => u.id === str(sp.assegnatario)) ? str(sp.assegnatario) : user.id,
    templateId: templates.some((t) => t.id === str(sp.template)) ? str(sp.template) : "",
    giorniPreavviso: 7,
  };
  const cancelHref = email ? `/email/${email.id}` : valori.clientId ? `/clienti/${valori.clientId}?tab=attivita` : "/attivita";
  const backLabel = email ? "Email" : valori.clientId ? "Scheda cliente" : "Attività";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={percorso ? `Avvia: ${percorso.nome}` : "Nuova attività"}
        description={
          percorso
            ? "Scegli il cliente e la data entro cui chiuderlo: nasce un'attività che segue i passaggi del percorso."
            : "Crea una scadenza o un'attività manuale, per un cliente o interna allo studio."
        }
        backHref={percorso && !valori.clientId && !email ? "/adempimenti#percorsi" : cancelHref}
        backLabel={percorso && !valori.clientId && !email ? "Adempimenti" : backLabel}
      />
      <Card>
        <CardBody>
          <TaskForm
            action={creaTask}
            valori={valori}
            clienti={clienti}
            utenti={utenti}
            templates={templates}
            submitLabel={percorso ? "Avvia il percorso" : "Crea attività"}
            cancelHref={cancelHref}
            daEmail={email ? { id: email.id, oggetto: email.subject || "(senza oggetto)", clientId: email.clientId, riservata: !email.clientId && !email.taskId } : undefined}
          />
        </CardBody>
      </Card>
    </div>
  );
}
