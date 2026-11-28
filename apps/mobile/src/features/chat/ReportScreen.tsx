import { newClientId, useApi } from "@agenteschat/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { GroupedFooter, GroupedHeader, GroupedList, GroupedRow, useToast } from "@/ui";
import { SettingsPage } from "../settings/parts";
import { useOrgId } from "../shared/hooks";
import { errorHaptic, goBack, successHaptic } from "../shared/parts";
import { overLimit, TextArea } from "../shared/TextArea";

/** The message being reported, handed over by its actions (a route can't carry its text). */
export interface ReportDraft {
  messageId: string;
  channelId: string;
  /** Who wrote it, as the conversation names them. */
  author: string;
  authorType: "agent" | "person" | "system";
  /** What it says, as the conversation shows it. */
  text: string;
}

let draft: ReportDraft | null = null;
export const setReportDraft = (next: ReportDraft | null) => {
  draft = next;
};

const REASONS = ["offensive", "misleading", "harmful", "other"] as const;
type Reason = (typeof REASONS)[number];
const DETAILS_LIMIT = { max: 1000 };
/** The server keeps at most 4000 characters of what a report is about (`FEEDBACK_ABOUT_MAX`). */
const QUOTE_LIMIT = 4000;

/**
 * Reporting a message, pushed from its actions: why (one of four), a few words if they like, Send in the bar. It goes
 * the feedback form's way (`POST /api/app/feedback`, ADR 0160), to whoever runs the server, with the message quoted
 * and its ids as facts. Google Play asks an app whose AI writes content to let people report offensive output without
 * leaving it.
 */
export function ReportScreen() {
  const { t } = useTranslation();
  const api = useApi();
  const orgId = useOrgId();
  const toast = useToast();
  const [about] = useState(() => draft);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = about !== null && reason !== null && !overLimit(details, DETAILS_LIMIT) && !busy;
  const send = async () => {
    if (!ready || !about || !reason) return;
    setBusy(true);
    try {
      const said = details.trim();
      await api.system.sendFeedback({
        id: newClientId(),
        text: `${t("mobile.report.title")}: ${t(`mobile.report.${reason}`)}${said ? `\n\n${said}` : ""}`,
        orgId,
        where: `/chat/${about.channelId}`,
        app: "mobile",
        about: { kind: "message", label: about.author.slice(0, 120), text: about.text.slice(0, QUOTE_LIMIT) },
        facts: [
          ["Report", reason],
          ["Message id", about.messageId],
          ["Channel id", about.channelId],
          ["Author type", about.authorType],
        ],
      });
      setReportDraft(null);
      successHaptic();
      toast({ title: t("mobile.report.sent"), icon: "check" });
      goBack();
    } catch {
      errorHaptic();
      toast({ title: t("mobile.app.failed"), icon: "x" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsPage
      title={t("mobile.report.title")}
      action={{ label: t("mobile.report.send"), disabled: !ready, onPress: () => void send() }}
      busy={busy}
    >
      {!about ? (
        <GroupedFooter>{t("mobile.report.gone")}</GroupedFooter>
      ) : (
        <>
          <GroupedHeader>{t("mobile.report.why")}</GroupedHeader>
          <GroupedList>
            {REASONS.map((r) => (
              <GroupedRow key={r} label={t(`mobile.report.${r}`)} checked={reason === r} onPress={() => setReason(r)} />
            ))}
          </GroupedList>
          <GroupedHeader>{t("mobile.report.details")}</GroupedHeader>
          <GroupedList>
            <TextArea
              value={details}
              onChangeText={setDetails}
              minHeight={96}
              limit={DETAILS_LIMIT}
              placeholder={t("mobile.report.placeholder")}
              accessibilityLabel={t("mobile.report.details")}
              style={styles.bare}
            />
          </GroupedList>
          <GroupedFooter>{t("mobile.report.note")}</GroupedFooter>
        </>
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({ bare: { borderWidth: 0, borderRadius: 0, backgroundColor: "transparent" } });
