import { PrivacyLink } from "@/components/privacy-link";
import { ChoiceMenu } from "@/components/choice-menu";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useLang } from "@/lib/i18n";
import { submitReport, type Subject, type ReportData } from "@/lib/device.functions";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "./ui/dialog";
import { Button } from "./ui/button";
export function Report({
  subject,
  control,
}: {
  subject: Subject;
  control?: { open: boolean; change: (v: boolean) => void };
}) {
  const tr = useLang().lang === "tr";
  const [localOpen, setLocalOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const open = control?.open ?? localOpen,
    setOpen = control?.change ?? setLocalOpen;
  const [reason, setReason] = useState<ReportData["reason"]>("abuse");
  const submit = useServerFn(submitReport);
  const label = tr ? "Şikâyet et" : "Report";
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!busy) setOpen(v);
      }}
    >
      {!control && (
        <DialogTrigger asChild>
          <button type="button" className="text-xs text-muted-foreground hover:underline px-2 py-1">
            {label}
          </button>
        </DialogTrigger>
      )}
      <DialogContent data-card-control>
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>
          {tr
            ? "Hesabın, içeriğin kimliği ve seçtiğin neden özel olarak kaydedilir. Karşı tarafa bildirim gitmez."
            : "Your account, the item reference and the reason are recorded privately. The other person is not notified."}
        </DialogDescription>
        <PrivacyLink area="report" />
        <ChoiceMenu
          aria-label={tr ? "Neden" : "Reason"}
          disabled={busy}

          value={reason}
          onValueChange={(choice) => setReason(choice as ReportData["reason"])}
        >
          <option value="abuse">
            {tr ? "Taciz veya zararlı içerik" : "Abuse or harmful content"}
          </option>
          <option value="spam">Spam</option>
          <option value="privacy">{tr ? "Gizlilik ihlali" : "Privacy violation"}</option>
          <option value="other">{tr ? "Diğer" : "Other"}</option>
        </ChoiceMenu>
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
            {tr ? "İptal" : "Cancel"}
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await submit({ data: { subject, reason } });
                toast.success(tr ? "Şikâyet kaydedildi" : "Report recorded");
                setOpen(false);
              } catch {
                toast.error(tr ? "Kaydedilemedi. Tekrar dene." : "Could not save. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr ? "Gönder" : "Submit"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
