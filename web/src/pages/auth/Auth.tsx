import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, AtSign, CheckCircle2, Clapperboard, Camera, MapPin, Sparkles, Star } from "lucide-react";
import { api, compact } from "../../api";
import { Logo } from "../../components/Shell";
import { LevelBadge, NICHES, UFS, VideoThumb } from "../../components/domain";
import { Button, Chips, ErrorBox, Field, Input, Loading, Select, Textarea, useApi, useToast } from "../../components/ui";
import { homeOf, useSession } from "../../session";

function AuthFrame({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-night lg:block">{side ?? <Showcase />}</div>
    </div>
  );
}

/** Painel ilustrado do login: vídeos verticais em colunas, como uma vitrine. */
function Showcase() {
  const cols = [
    ["#ff6b4a", "#5b3fd6", "#0e9f8a"],
    ["#5b3fd6", "#d6336c", "#ff6b4a"],
    ["#0e9f8a", "#ff6b4a", "#5b3fd6"],
  ];
  return (
    <div className="absolute inset-0 flex flex-col justify-between p-12">
      <div className="absolute inset-0 flex gap-5 px-10 opacity-90" style={{ transform: "rotate(-8deg) scale(1.25)", transformOrigin: "60% 40%" }}>
        {cols.map((c, i) => (
          <div key={i} className="flex flex-1 flex-col gap-5" style={{ marginTop: i * 70 - 60 }}>
            {c.map((color, j) => (
              <div key={j} className="relative aspect-[9/16] rounded-3xl shadow-2xl" style={{ background: `linear-gradient(170deg, ${color}, #1b1130 85%)` }}>
                <div className="absolute top-[38%] left-1/2 h-[26%] w-[34%] -translate-x-1/2 rounded-2xl bg-white/85" />
                <div className="absolute top-[33%] left-1/2 h-[7%] w-[22%] -translate-x-1/2 rounded-lg bg-white/50" />
                <div className="absolute right-4 bottom-5 left-4 space-y-1.5">
                  <div className="h-2 w-2/3 rounded-full bg-white/70" />
                  <div className="h-2 w-1/3 rounded-full bg-white/40" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="relative mt-auto max-w-md rounded-3xl bg-night/80 p-7 backdrop-blur">
        <p className="text-[32px] leading-[1.05] font-extrabold text-white">Creators, marcas e conteúdo num lugar só.</p>
        <p className="mt-3 text-white/70">Briefing, gravação, aprovação, direitos de uso e pagamento, com a comunidade toda no WhatsApp.</p>
      </div>
    </div>
  );
}

export function Login() {
  const { setMe } = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [demoCode, setDemoCode] = useState<string>();
  const send = async () => {
    setBusy(true);
    try {
      const r = await api.post("/api/auth/code", { email });
      setStep("code");
      setDemoCode(r.demo_code);
      if (r.demo_code) setCode(r.demo_code);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    try {
      const me = await api.post("/api/auth/verify", { email, code });
      setMe(me);
      nav(homeOf(me.user.role), { replace: true });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame>
      {step === "email" ? (
        <form onSubmit={(e) => (e.preventDefault(), void send())}>
          <h1 className="text-[34px] leading-tight font-extrabold tracking-tight">Entrar</h1>
          <p className="mt-2 text-ink-3">Sem senha: mandamos um código para o seu e-mail.</p>
          <Field label="E-mail" className="mt-7">
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
          </Field>
          <Button type="submit" size="lg" className="mt-4 w-full" loading={busy}>Receber código</Button>
          <p className="mt-8 text-center text-sm text-ink-3">
            É creator e ainda não tem cadastro? <Link to="/cadastro" className="font-bold text-brand">Quero participar</Link>
          </p>
        </form>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), void verify())}>
          <button type="button" onClick={() => setStep("email")} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Trocar e-mail</button>
          <h1 className="text-[34px] leading-tight font-extrabold tracking-tight">Confira seu e-mail</h1>
          <p className="mt-2 text-ink-3">Mandamos um código de 6 números para <b className="text-ink">{email}</b>. Ele vale por 15 minutos.</p>
          {demoCode && <p className="mt-4 rounded-xl bg-soft px-4 py-3 text-sm text-brand">Demonstração: o código já foi preenchido para você.</p>}
          <Field label="Código" className="mt-6">
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-2xl font-extrabold tracking-[0.5em]" />
          </Field>
          <Button type="submit" size="lg" className="mt-4 w-full" loading={busy} disabled={code.length !== 6}>Entrar</Button>
          <button type="button" onClick={send} className="mt-4 w-full text-center text-sm font-semibold text-brand">Reenviar código</button>
        </form>
      )}
    </AuthFrame>
  );
}

export function Signup() {
  const [params] = useSearchParams();
  const ref = params.get("ref") ?? "";
  const toast = useToast();
  const nav = useNavigate();
  const { data: info } = useApi(() => api.get(`/api/public/info${ref ? `?ref=${ref}` : ""}`), [ref]);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [codeOk, setCodeOk] = useState<boolean | null>(null);
  const [f, setF] = useState<any>({ name: "", email: "", phone: "", birth: "", gender: "", city: "", uf: "SP", niches: [], instagram: "", ig_followers: "", tiktok: "", tt_followers: "", bio: "", code: "", accept: false });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  useEffect(() => {
    if (!f.name || f.code) return;
    set("code", f.name.split(" ")[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) + "10");
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (f.code.length < 3) return setCodeOk(null);
    const t = setTimeout(() => api.get(`/api/auth/code-available?code=${encodeURIComponent(f.code)}`).then((r) => setCodeOk(r.available)), 350);
    return () => clearTimeout(t);
  }, [f.code]);
  const steps = ["Seus dados", "Redes e nichos", "Seu código"];
  const next = () => {
    if (step === 0 && (f.name.trim().split(/\s+/).length < 2 || !f.email.includes("@") || f.phone.replace(/\D/g, "").length < 10)) return toast.error("Preencha nome completo, e-mail e WhatsApp com DDD.");
    if (step === 1 && (!f.niches.length || (!f.instagram && !f.tiktok))) return toast.error("Escolha pelo menos um nicho e informe uma rede.");
    setStep(step + 1);
  };
  const submit = async () => {
    setBusy(true);
    try {
      await api.post("/api/auth/signup", { ...f, ref });
      setStep(3);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  if (step === 3)
    return (
      <AuthFrame>
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-ok" />
          <h1 className="mt-4 text-[30px] font-extrabold">Cadastro enviado!</h1>
          <p className="mt-2 text-ink-3">O time da {info?.agency_name ?? "agência"} vai olhar seu perfil. Quando aprovar, você recebe um aviso no WhatsApp com o link da nossa comunidade.</p>
          <Button size="lg" className="mt-6 w-full" onClick={() => nav("/entrar")}>Entrar no app</Button>
        </div>
      </AuthFrame>
    );
  return (
    <AuthFrame>
      <h1 className="text-[32px] leading-tight font-extrabold tracking-tight">Seja creator {info?.agency_name ? `da ${info.agency_name.split(" ")[0]}` : ""}</h1>
      <p className="mt-2 text-ink-3">Campanhas pagas com marcas, produtos para gravar e comissão nas vendas.</p>
      {info?.referrer && <p className="mt-3 rounded-xl bg-soft px-4 py-2.5 text-sm font-semibold text-brand">Você chegou pela indicação de {info.referrer}.</p>}
      <div className="mt-6 mb-6 flex gap-2">
        {steps.map((s, i) => (
          <div key={s} className="flex-1">
            <div className={`h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-ink/10"}`} />
            <p className={`mt-1.5 text-[12px] font-semibold ${i === step ? "text-ink" : "text-ink-3"}`}>{s}</p>
          </div>
        ))}
      </div>
      {step === 0 && (
        <div className="space-y-4">
          <Field label="Nome completo"><Input id="name" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" /></Field>
          <Field label="E-mail"><Input id="semail" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></Field>
          <Field label="WhatsApp com DDD" hint="É por ele que a gente fala com você e te coloca na comunidade."><Input id="phone" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="(11) 90000-0000" /></Field>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Field label="Cidade"><Input id="city" value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
            <Field label="UF"><Select id="uf" value={f.uf} onChange={(e) => set("uf", e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nascimento"><Input id="birth" type="date" value={f.birth} onChange={(e) => set("birth", e.target.value)} /></Field>
            <Field label="Gênero"><Select id="gender" value={f.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Prefiro não dizer</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option><option value="outro">Outro</option></Select></Field>
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-4">
          <Field label="Sobre o que você cria?"><Chips options={NICHES} value={f.niches} onChange={(v) => set("niches", v)} /></Field>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="Instagram"><Input id="ig" value={f.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@seuperfil" /></Field>
            <Field label="Seguidores"><Input id="igf" inputMode="numeric" value={f.ig_followers} onChange={(e) => set("ig_followers", e.target.value.replace(/\D/g, ""))} /></Field>
          </div>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="TikTok"><Input id="tt" value={f.tiktok} onChange={(e) => set("tiktok", e.target.value)} placeholder="@seuperfil" /></Field>
            <Field label="Seguidores"><Input id="ttf" inputMode="numeric" value={f.tt_followers} onChange={(e) => set("tt_followers", e.target.value.replace(/\D/g, ""))} /></Field>
          </div>
          <Field label="Conte um pouco sobre você" hint="Opcional. Ajuda a gente a te chamar para as campanhas certas."><Textarea id="bio" rows={3} value={f.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          <Field label="Seu código" hint={codeOk === false ? "Esse código não está disponível. Escolha outro." : "Vira o seu cupom nas marcas e o seu link de indicação. Letras e números."}>
            <Input id="code" value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} className={`text-lg font-extrabold tracking-wider ${codeOk === false ? "border-bad" : codeOk ? "border-ok" : ""}`} />
          </Field>
          <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
            <input type="checkbox" checked={f.accept} onChange={(e) => set("accept", e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-brand)]" />
            <span>Li e aceito os termos de uso e a política de privacidade. {info?.terms}</span>
          </label>
        </div>
      )}
      <div className="mt-6 flex gap-2">
        {step > 0 && <Button variant="outline" size="lg" onClick={() => setStep(step - 1)}>Voltar</Button>}
        {step < 2 ? <Button size="lg" className="flex-1" onClick={next}>Continuar</Button> : <Button size="lg" className="flex-1" loading={busy} disabled={!f.accept || codeOk === false} onClick={submit}>Enviar cadastro</Button>}
      </div>
      <p className="mt-6 text-center text-sm text-ink-3">Já tem cadastro? <Link to="/entrar" className="font-bold text-brand">Entrar</Link></p>
    </AuthFrame>
  );
}

/** Mídia kit público do creator (link para a agência enviar às marcas). */
export function MediaKit({ slug: slugProp, embedded }: { slug?: string; embedded?: boolean }) {
  const params = useParams();
  const slug = slugProp ?? params.slug!;
  const { data: k, error, loading } = useApi(() => api.get(`/api/public/kit/${slug}`), [slug]);
  if (loading) return <Loading />;
  if (error || !k) return <div className="p-6"><ErrorBox error={error ?? "Não encontrado"} /></div>;
  const body = (
    <div className="mx-auto max-w-[980px]">
      <div className="overflow-hidden rounded-3xl bg-night text-white">
        <div className="grid gap-6 p-6 sm:p-10 md:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="flex items-center gap-4">
              <span className="flex h-20 w-20 items-center justify-center rounded-3xl text-3xl font-extrabold" style={{ background: k.color }}>{k.name.split(" ").map((p: string) => p[0]).slice(0, 2).join("")}</span>
              <div>
                <h1 className="text-[34px] leading-none font-extrabold">{k.name}</h1>
                <p className="mt-2 flex items-center gap-1 text-white/70"><MapPin className="h-4 w-4" /> {k.city}/{k.uf}</p>
              </div>
            </div>
            <p className="mt-5 text-[17px] text-white/85">{k.bio}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(k.niches ?? []).map((n: string) => <span key={n} className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">{n}</span>)}
              <LevelBadge level={k.level} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 self-end">
            {[
              [<Camera key="i" className="h-4 w-4" />, "Instagram", compact(k.ig_followers), k.instagram],
              [<AtSign key="t" className="h-4 w-4" />, "TikTok", compact(k.tt_followers), k.tiktok],
              [<Clapperboard key="v" className="h-4 w-4" />, "Vídeos aprovados", k.stats.videos, `${k.stats.brands} marcas`],
              [<Star key="s" className="h-4 w-4" />, "Nota das marcas", k.stats.rating ?? "—", `${k.stats.ratings} avaliações`],
            ].map(([icon, label, value, sub], i) => (
              <div key={i} className="rounded-2xl bg-white/8 p-4">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-white/60">{icon} {label}</p>
                <p className="mt-1 text-2xl font-extrabold">{value}</p>
                <p className="truncate text-xs text-white/50">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <h2 className="mt-8 mb-3 text-xl font-extrabold">Portfólio</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {k.portfolio.map((p: any) => (
          <div key={p.id}>
            <VideoThumb thumb={p.thumb} src={p.url} />
            <p className="mt-1.5 truncate text-sm font-semibold">{p.title}</p>
          </div>
        ))}
      </div>
      {k.brands.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 text-xl font-extrabold">Marcas com quem já trabalhou</h2>
          <div className="flex flex-wrap gap-2">{k.brands.map((b: any) => <span key={b.name} className="rounded-full border border-line bg-panel px-4 py-2 font-bold" style={{ color: b.color }}>{b.name}</span>)}</div>
        </>
      )}
    </div>
  );
  if (embedded) return body;
  return (
    <div className="min-h-dvh px-4 py-6 sm:px-8">
      <div className="mx-auto mb-6 flex max-w-[980px] items-center justify-between"><Logo /><span className="flex items-center gap-1 text-sm font-semibold text-ink-3"><Sparkles className="h-4 w-4 text-coral" /> Mídia kit</span></div>
      {body}
    </div>
  );
}
