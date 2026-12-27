import { BarList } from "@/components/bar-list";
import { Figures } from "@/components/figures";
import { Panel } from "@/components/panel";
import { int } from "@/lib/format";
import { cloudName, type AdminReport } from "@/lib/model";

export function Saves({ data }: { data: AdminReport }) {
  const s = data.saves;
  const cloud = data.report ? Object.entries(data.report.cloud).sort((a, b) => b[1] - a[1]) : [];
  return (
    <>
      <Figures
        items={[
          { label: "Sauvegardes en ligne", value: int(s.saves), note: "parties gardées sur le serveur" },
          { label: "Écrites sur la période", value: int(s.active) },
          { label: "Appareils reliés", value: int(s.devices), note: "un jeton d'accès par appareil" },
          { label: "Sur plusieurs appareils", value: int(s.shared), note: "parties reprises ailleurs par un code" },
        ]}
      />
      {data.report && (
        <Panel
          title="Gestes des joueurs"
          description="Ce que les joueurs ont fait de la sauvegarde en ligne sur la période."
        >
          <BarList
            unit="fois"
            rows={cloud.map(([k, v]) => ({ key: k, label: cloudName(k), value: v }))}
            empty="Aucun geste de sauvegarde en ligne sur la période."
          />
        </Panel>
      )}
    </>
  );
}
