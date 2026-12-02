import { ExternalLink, Info } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { loadFamilyRecords, schemeFacts, visibleMembers } from "@/lib/family-facts";
import { matchSchemes, UNKNOWN_FACT_TEXT } from "@/lib/schemes/match";
import { schemes } from "@/data";
import { MemberChips } from "@/components/family/MemberChips";
import { AskVhn } from "@/components/family/AskVhn";
import { StageTracker } from "@/components/schemes/StageTracker";
import { LastChecked } from "@/components/DataStatus";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Schemes" };

const host = (u: string) => new URL(u).host;

export default async function Schemes({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { m } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  const family = visibleMembers(hh.members);
  const me = family.find((x) => x.name === profile.display_name) ?? family[0];
  const member = family.find((x) => x.id === m) ?? me;
  const rec = await loadFamilyRecords([member.id]);
  // family screens never show sensitive schemes (guardrail 22)
  const matches = matchSchemes(schemes.schemes, schemeFacts(member, hh.flags, rec.conditions, hh.today), { includeSensitive: false });
  const yes = matches.filter((x) => x.result === "may_be_eligible");
  const ask = matches.filter((x) => x.result === "ask_vhn");

  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Schemes</h1>
      <MemberChips members={family} selected={member.id} base="/b/schemes" />

      <p className="flex gap-2 rounded-xl bg-accent-soft p-4 text-accent">
        <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
        <span>
          <span className="font-semibold">{member.name} may be eligible</span> for these. {schemes.copy_rule.replace("You may be eligible. ", "")} Each benefit is separate; they
          are not added together.
        </span>
      </p>

      {yes.length === 0 && <p className="panel p-4 text-ink-2">No matching schemes found for {member.name} yet. Ask your VHN.</p>}
      <ul className="space-y-4">
        {yes.map(({ scheme: s }) => (
          <li key={s.id} className="panel p-4">
            <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-accent">You may be eligible</p>
            <h2 className="mt-1 text-[1.1875rem] font-semibold leading-snug">{s.name}</h2>
            <p className="mt-1 text-ink-2">{s.benefit_text}</p>
            <dl className="mt-3 grid gap-2 rounded-xl bg-sunken p-3 text-[0.9375rem]">
              <div>
                <dt className="font-semibold">Where to go</dt>
                <dd className="text-ink-2">{s.where ?? "Not yet available. Ask your VHN."}</dd>
              </div>
              <div>
                <dt className="font-semibold">Documents</dt>
                <dd className="text-ink-2">{s.documents?.join(", ") ?? "Not yet available. Ask your VHN."}</dd>
              </div>
            </dl>
            <StageTracker scheme={s} stages={rec.stages.filter((x) => x.scheme_id === s.id)} />
            <div className="mt-3 grid gap-2">
              {s.official_url && (
                <a href={s.official_url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                  Official site: {host(s.official_url)} <ExternalLink className="size-4" aria-hidden />
                </a>
              )}
              <AskVhn memberId={member.id} topic="scheme" text={`${member.name} asked about ${s.name}.`} vhn={hh.worker?.name} />
              {s.id === "cmchis" && <ComingSoon module="cmchis_card" compact />}
            </div>
            <div className="mt-3">
              <LastChecked date={s.last_verified} status={s.status} />
            </div>
          </li>
        ))}
      </ul>

      {ask.length > 0 && (
        <section className="panel p-4" aria-labelledby="ask-h">
          <h2 id="ask-h" className="font-semibold">
            Ask your VHN about
          </h2>
          <p className="text-[0.9375rem] text-muted">These might apply, but we don&rsquo;t have enough information yet.</p>
          <ul className="mt-3 space-y-3">
            {ask.map(({ scheme: s, unknownFacts }) => (
              <li key={s.id}>
                <p className="font-medium">{s.name}</p>
                <p className="text-[0.9375rem] text-ink-2">We don&rsquo;t know {unknownFacts.map((f) => UNKNOWN_FACT_TEXT[f] ?? f).join(" or ")}.</p>
                <div className="mt-2">
                  <AskVhn memberId={member.id} topic="scheme" text={`${member.name} asked whether ${s.name} applies.`} vhn={hh.worker?.name} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
