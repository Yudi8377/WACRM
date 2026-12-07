"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Package,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { CorporateFooter, CorporateNavbar } from "@/components/brand-chrome";

const WorkspaceApp = dynamic(
  () => import("@/components/crm/workspace-app").then((m) => m.WorkspaceApp),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs font-semibold text-emerald-300">
        Memuat Workspace WACRM Commercial OS...
      </div>
    ),
  },
);
import {
  authenticateLocalCommercialAccount,
  clearCommercialSession,
  detectClientPlatform,
  loadCommercialSession,
  registerLocalCommercialAccount,
  resetLocalCommercialPassword,
  saveCommercialSession,
  TRIAL_DURATION_DAYS,
  upsertLocalCommercialAccountFromCloud,
  type CommercialUserSession,
} from "@/lib/access-control";
import { authClient } from "@/lib/auth-client";
import { formatIdr, type BusinessModelId, type VillageSectorId } from "@/lib/crm-types";
import {
  inferBusinessModelFromText,
  resolveBusinessContext,
} from "@/lib/business-context-engine";
import {
  INDUSTRY_PARENT_GROUPS,
  getSubSectorByCode,
  getSubSectorsByModelId,
  inferSubSectorFromText,
} from "@/lib/industry-subsectors";
import { scrubAllClientStorageDemoData } from "@/lib/demo-data-cleaner";
import { createDemoWorkspaceAdapter } from "@/lib/demo-store";
import { APP_EDITIONS, saveTenantEdition } from "@/lib/editions";
import { clearLegacyUnscopedLicenseStorage } from "@/lib/license-crypto";
import {
  authenticateWithBiometric,
  detectBiometricCapability,
  getLatestEnrolledBiometricProfile,
  type BiometricCapability,
  type EnrolledBiometricProfile,
} from "@/lib/biometric-auth";
import { evaluatePasswordStrength } from "@/lib/security";
import { loadStoreProfile, saveStoreProfile } from "@/lib/store-profile";

type AuthMode = "signin" | "signup" | "forgot";

const emptySubscribe = () => () => {};

function mapModelToVillageSector(model?: string | null): VillageSectorId {
  switch (model) {
    case "fnb_catering":
      return "olahan_pangan";
    case "agribusiness_coop":
      return "pertanian";
    case "custom_manufacturing":
      return "kerajinan_konveksi";
    case "clinic_service_booking":
    case "rental_hospitality":
    case "education_training":
    case "media_agency":
    case "professional_services":
    case "construction_property":
    case "travel_logistics":
      return "jasa_wisata";
    case "retail_trade":
    case "b2b_distributor":
    default:
      return "perdagangan_warung";
  }
}

export function CommercialAuthGate({
  initialMode = "signup",
}: {
  initialMode?: AuthMode;
}) {
  const router = useRouter();
  const adapter = useMemo(() => createDemoWorkspaceAdapter(), []);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const [session, setSession] = useState<CommercialUserSession | null>(() =>
    typeof window !== "undefined" ? loadCommercialSession() : null,
  );
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [dbReady, setDbReady] = useState<boolean>(false);

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Sign Up fields (Starter UMKM Gratis Selamanya / Trial 14h Growth Pro / Trial 7h Enterprise)
  const [regName, setRegName] = useState("");
  const [regBusiness, setRegBusiness] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regVillageName, setRegVillageName] = useState("");
  const [regDusun, setRegDusun] = useState("");
  const [regKecamatan, setRegKecamatan] = useState("");
  const [regKabupaten, setRegKabupaten] = useState("");
  const [regProvinsi, setRegProvinsi] = useState("");
  const [regBusinessModel, setRegBusinessModel] = useState<BusinessModelId>("retail_trade");
  const [regSubSectorCode, setRegSubSectorCode] = useState<string>("TPL-RTL-12A");
  const [regModelManuallyPicked, setRegModelManuallyPicked] = useState(false);
  const [regEdition, setRegEdition] = useState<"starter" | "pro" | "enterprise">("starter");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);

  // Forgot Password 2-step fields
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotPreviewCode, setForgotPreviewCode] = useState<string | null>(null);
  const [forgotNewPass, setForgotNewPass] = useState("");
  const [showForgotPass, setShowForgotPass] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [biometricCap, setBiometricCap] = useState<BiometricCapability | null>(null);
  const [enrolledBiometric, setEnrolledBiometric] = useState<EnrolledBiometricProfile | null>(null);
  const [showPinLogin, setShowPinLogin] = useState(false);
  const [quickPin, setQuickPin] = useState("");

  // A browser-cached session is only a hint. If the authoritative account was
  // deleted (or the session no longer matches it), end the local session now.
  useEffect(() => {
    const cached = loadCommercialSession();
    if (!cached?.email) return;
    let active = true;
    fetch(`/api/auth/commercial-session?email=${encodeURIComponent(cached.email)}`, {
      cache: "no-store",
    })
      .then((res) => {
        if (!active || (res.status !== 404 && res.status !== 401)) return;
        clearCommercialSession();
        setSession(null);
        setNotice("Akun ini sudah tidak aktif. Silakan masuk kembali atau hubungi admin.");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    detectBiometricCapability()
      .then((cap) => {
        if (active) {
          setBiometricCap(cap);
          setEnrolledBiometric(getLatestEnrolledBiometricProfile());
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function handleBiometricSignIn(explicitPin?: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await authenticateWithBiometric(
        loginEmail || undefined,
        explicitPin ?? (quickPin.trim() || undefined),
      );
      if (!res.ok || !res.session) {
        if (res.requiresPin) {
          setShowPinLogin(true);
        }
        setError(res.error || "Verifikasi biometrik gagal.");
        return;
      }
      setShowPinLogin(false);
      setQuickPin("");
      activateSession(res.session);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    fetch("/api/system/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { readyForLiveAuth?: boolean } | null) => {
        if (data) setDbReady(Boolean(data.readyForLiveAuth));
      })
      .catch(() => setDbReady(false));
  }, []);

  // Hydrate form automatically when user arrives from Website Enterprise / referral link
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qMode = params.get("mode");
    const qEmail = params.get("email")?.trim() || "";
    const qName = params.get("name")?.trim() || "";
    const qBusiness = params.get("business")?.trim() || "";
    const qPhone = params.get("phone")?.trim() || "";
    const qCity = params.get("city")?.trim() || "";
    const qEdition = params.get("edition")?.trim().toLowerCase() || "";
    const qModel = params.get("model")?.trim() as BusinessModelId | undefined;
    const qSub = params.get("sub")?.trim() || "";

    if (qMode === "signin" || qMode === "signup" || qMode === "forgot") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill from the URL query after mount; avoids an SSR hydration mismatch
      setMode(qMode);
    }
    if (qEmail) {
      setRegEmail(qEmail);
      setLoginEmail(qEmail);
      setForgotEmail(qEmail);
    }
    if (qName) setRegName(qName);
    if (qBusiness) setRegBusiness(qBusiness);
    if (qPhone) setRegPhone(qPhone);
    if (qCity) setRegKabupaten(qCity);
    if (qEdition === "starter" || qEdition === "pro" || qEdition === "enterprise") {
      setRegEdition(qEdition);
    }
    if (qSub) {
      const subObj = getSubSectorByCode(qSub);
      if (subObj) {
        setRegBusinessModel(subObj.parentModelId);
        setRegSubSectorCode(subObj.code);
        setRegModelManuallyPicked(true);
      }
    } else if (qModel && INDUSTRY_PARENT_GROUPS.some((g) => g.modelId === qModel)) {
      setRegBusinessModel(qModel);
      const firstSub = getSubSectorsByModelId(qModel)[0];
      if (firstSub) setRegSubSectorCode(firstSub.code);
      setRegModelManuallyPicked(true);
    }
    if (qEmail && (qName || qBusiness) && qMode !== "signin") {
      setNotice(
        "Data pendaftaran dari Website Enterprise telah terisi otomatis. Buat kata sandi Anda di bawah untuk mengaktifkan ruang kerja WACRM.",
      );
    }
  }, []);

  const regStrength = useMemo(() => evaluatePasswordStrength(regPassword), [regPassword]);
  const forgotStrength = useMemo(() => evaluatePasswordStrength(forgotNewPass), [forgotNewPass]);
  const clientPlatform = useMemo(
    () => (isClient ? detectClientPlatform() : "web"),
    [isClient],
  );

  function activateSession(
    next: CommercialUserSession,
    explicitIndustry?:
      | BusinessModelId
      | {
          businessModel?: BusinessModelId;
          businessSubSectorCode?: string;
          businessSubSectorName?: string;
        },
  ) {
    const industryOpts =
      typeof explicitIndustry === "string"
        ? { businessModel: explicitIndustry }
        : (explicitIndustry ?? {});
    const hasVerifiedPaidKey = Boolean(next.hasPaidLicense && next.licenseKey);
    const hasActiveTierTrial =
      !hasVerifiedPaidKey &&
      (next.editionId === "pro" || next.editionId === "enterprise") &&
      Boolean(next.trialEndsAt && Date.parse(next.trialEndsAt) > Date.now());
    const strictEdition = hasVerifiedPaidKey
      ? next.editionId
      : hasActiveTierTrial
        ? next.editionId
        : "starter";

    const normalizedSession: CommercialUserSession = {
      ...next,
      editionId: strictEdition,
      hasPaidLicense: hasVerifiedPaidKey,
    };
    if (!normalizedSession.hasPaidLicense) {
      clearLegacyUnscopedLicenseStorage(adapter.tenantId);
    }
    saveCommercialSession(normalizedSession);
    saveTenantEdition(adapter.tenantId, strictEdition);

    // Automatically remove any built-in sample/demo data while preserving 100% of user data
    scrubAllClientStorageDemoData(adapter.tenantId, {
      businessName: normalizedSession.businessName,
      displayName: normalizedSession.displayName,
      email: normalizedSession.email,
      phone: normalizedSession.phone,
      city: normalizedSession.kabupaten || normalizedSession.city,
      address: normalizedSession.address,
      villageName: normalizedSession.villageName,
      dusun: normalizedSession.dusun,
      kecamatan: normalizedSession.kecamatan,
      kabupaten: normalizedSession.kabupaten,
      provinsi: normalizedSession.provinsi,
      businessSector: normalizedSession.businessSector,
    });

    if (normalizedSession.businessName) {
      const store = loadStoreProfile(adapter.tenantId, normalizedSession.businessName);
      const composedAddress = [
        normalizedSession.dusun,
        normalizedSession.villageName,
        normalizedSession.kecamatan,
        normalizedSession.kabupaten || normalizedSession.city,
        normalizedSession.provinsi,
      ]
        .filter((part) => Boolean(part && part.trim()))
        .join(", ");
      const inferredModel = resolveBusinessContext({
        ...store,
        businessName: store.businessName?.trim() || normalizedSession.businessName,
        businessSector: store.businessSector || normalizedSession.businessSector,
        businessModel: industryOpts.businessModel ?? store.businessModel,
      }).modelId;
      const explicitSub = industryOpts.businessSubSectorCode
        ? getSubSectorByCode(industryOpts.businessSubSectorCode)
        : undefined;
      saveStoreProfile(adapter.tenantId, {
        ...store,
        businessName: store.businessName?.trim() || normalizedSession.businessName,
        email: store.email?.trim() || normalizedSession.email,
        phone: store.phone?.trim() || normalizedSession.phone || "",
        address: store.address?.trim() || normalizedSession.address || composedAddress || "",
        city: store.city?.trim() || normalizedSession.kabupaten || normalizedSession.city || "",
        villageName: store.villageName?.trim() || normalizedSession.villageName || "",
        dusun: store.dusun?.trim() || normalizedSession.dusun || "",
        kecamatan: store.kecamatan?.trim() || normalizedSession.kecamatan || "",
        kabupaten: store.kabupaten?.trim() || normalizedSession.kabupaten || normalizedSession.city || "",
        provinsi: store.provinsi?.trim() || normalizedSession.provinsi || "",
        businessSector: store.businessSector || normalizedSession.businessSector,
        businessModel: industryOpts.businessModel ?? store.businessModel ?? inferredModel,
        businessSubSectorCode:
          industryOpts.businessSubSectorCode ?? explicitSub?.code ?? store.businessSubSectorCode,
        businessSubSectorName:
          industryOpts.businessSubSectorName ?? explicitSub?.name ?? store.businessSubSectorName,
      });
    }
    setSession(normalizedSession);
  }

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const cleanEmail = loginEmail.trim().toLowerCase();
      if (!cleanEmail || !loginPassword) {
        setError("Masukkan email dan kata sandi Anda.");
        return;
      }

      // 1. Try Better Auth Neon Cloud Sign-In when database is configured
      if (dbReady) {
        try {
          const cloudRes = await authClient.signIn.email({
            email: cleanEmail,
            password: loginPassword,
          });
          if (!cloudRes.error && cloudRes.data?.user) {
            const now = new Date();
            const trialEnd = new Date(
              now.getTime() + TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
            ).toISOString();
            const existingLocal = authenticateLocalCommercialAccount(cleanEmail, loginPassword).account;
            const cached = upsertLocalCommercialAccountFromCloud({
              id: cloudRes.data.user.id,
              email: cloudRes.data.user.email,
              password: loginPassword,
              displayName: cloudRes.data.user.name || existingLocal?.displayName || cleanEmail.split("@")[0],
              businessName: existingLocal?.businessName || "Toko WACRM",
              city: existingLocal?.city,
              role: existingLocal?.role || "owner",
              editionId: existingLocal?.editionId || "starter",
              hasPaidLicense: existingLocal?.hasPaidLicense ?? false,
              licenseKey: existingLocal?.licenseKey ?? null,
              trialStartedAt: existingLocal?.trialStartedAt || now.toISOString(),
              trialEndsAt: existingLocal?.trialEndsAt || trialEnd,
              platform: clientPlatform,
            });
            activateSession({
              userId: cached.id,
              email: cached.email,
              displayName: cached.displayName,
              businessName: cached.businessName,
              city: cached.city,
              role: cached.role,
              editionId: cached.editionId,
              authProvider: "cloud_neon",
              hasPaidLicense: Boolean(cached.hasPaidLicense),
              licenseKey: cached.licenseKey ?? null,
              trialStartedAt: cached.trialStartedAt,
              trialEndsAt: cached.trialEndsAt,
              platform: clientPlatform,
              signedInAt: now.toISOString(),
            });
            return;
          }
        } catch {
          // Fall back cleanly to Neon commercial tenant auth & local auth
        }
      }

      // 2. Try Durable Neon Commercial Tenant Registry Sign-In (works across devices & after cache clear!)
      let serverAuthError: string | null = null;
      try {
        const commRes = await fetch("/api/auth/commercial-signin", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password: loginPassword }),
        });
        const commData = (await commRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          tenant?: {
            id: string;
            fullName: string;
            businessName: string;
            email: string;
            phone?: string;
            city?: string;
            address?: string;
            villageName?: string;
            dusun?: string;
            kecamatan?: string;
            kabupaten?: string;
            provinsi?: string;
            businessSector?: VillageSectorId;
            businessModel?: BusinessModelId;
            businessSubSectorCode?: string;
            businessSubSectorName?: string;
            editionId: "starter" | "pro" | "enterprise" | "sovereign";
            licenseStatus: string;
            licenseKey?: string | null;
            trialStartedAt?: string;
            trialEndsAt?: string;
          };
        } | null;
        if (commRes.ok && commData?.ok && commData.tenant) {
          if (commData.ok && commData.tenant) {
            const t = commData.tenant;
            const hasPaid = Boolean(t.licenseKey && t.licenseStatus === "active");
            const cached = upsertLocalCommercialAccountFromCloud({
              id: t.id,
              email: t.email,
              password: loginPassword,
              displayName: t.fullName,
              businessName: t.businessName,
              phone: t.phone,
              city: t.city,
              address: t.address,
              villageName: t.villageName,
              dusun: t.dusun,
              kecamatan: t.kecamatan,
              kabupaten: t.kabupaten,
              provinsi: t.provinsi,
              businessSector: t.businessSector,
              role: "owner",
              editionId: t.editionId,
              hasPaidLicense: hasPaid,
              licenseKey: t.licenseKey ?? null,
              trialStartedAt: t.trialStartedAt,
              trialEndsAt: t.trialEndsAt,
              platform: clientPlatform,
            });
            activateSession(
              {
                userId: cached.id,
                email: cached.email,
                displayName: cached.displayName,
                businessName: cached.businessName,
                phone: cached.phone,
                city: cached.city,
                address: cached.address,
                villageName: cached.villageName,
                dusun: cached.dusun,
                kecamatan: cached.kecamatan,
                kabupaten: cached.kabupaten,
                provinsi: cached.provinsi,
                businessSector: cached.businessSector,
                role: cached.role,
                editionId: cached.editionId,
                authProvider: "cloud_neon",
                hasPaidLicense: Boolean(cached.hasPaidLicense),
                licenseKey: cached.licenseKey ?? null,
                trialEditionId: cached.trialEditionId,
                usedTrialEditions: cached.usedTrialEditions,
                trialStartedAt: cached.trialStartedAt,
                trialEndsAt: cached.trialEndsAt,
                platform: clientPlatform,
                signedInAt: new Date().toISOString(),
              },
              {
                businessModel: t.businessModel,
                businessSubSectorCode: t.businessSubSectorCode,
                businessSubSectorName: t.businessSubSectorName,
              },
            );
            return;
          }
        } else if (commData?.error) {
          serverAuthError = commData.error;
        }
      } catch {
        // Offline / transient network fallback below
      }

      // 3. Local registered commercial account auth (works offline too)
      const localRes = authenticateLocalCommercialAccount(cleanEmail, loginPassword);
      if (!localRes.ok || !localRes.account) {
        setError(serverAuthError || localRes.error || "Email atau kata sandi tidak valid.");
        return;
      }

      // Background sync to Neon so future cross-device sign-ins always recognize this email
      fetch("/api/auth/register-tenant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName: localRes.account.displayName,
          businessName: localRes.account.businessName,
          email: localRes.account.email,
          phone: localRes.account.phone || "",
          city: localRes.account.city || "Indonesia",
          platform: clientPlatform,
          editionId:
            localRes.account.editionId === "pro" || localRes.account.editionId === "enterprise"
              ? localRes.account.editionId
              : "starter",
          password: loginPassword,
        }),
      }).catch(() => undefined);

      activateSession({
        userId: localRes.account.id,
        email: localRes.account.email,
        displayName: localRes.account.displayName,
        businessName: localRes.account.businessName,
        city: localRes.account.city,
        role: localRes.account.role,
        editionId: localRes.account.editionId,
        authProvider: "workspace_local",
        hasPaidLicense: localRes.account.hasPaidLicense ?? false,
        licenseKey: localRes.account.licenseKey ?? null,
        trialEditionId: localRes.account.trialEditionId,
        usedTrialEditions: localRes.account.usedTrialEditions,
        trialStartedAt: localRes.account.trialStartedAt || localRes.account.createdAt,
        trialEndsAt: localRes.account.trialEndsAt,
        platform: clientPlatform,
        signedInAt: new Date().toISOString(),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSignUp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (regName.trim().length < 2) {
      setError("Masukkan nama lengkap minimal 2 karakter.");
      return;
    }
    if (regBusiness.trim().length < 2) {
      setError("Masukkan nama toko / usaha Anda.");
      return;
    }
    if (regPassword !== regConfirm) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    if (regStrength.score < 2) {
      setError("Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf & angka.");
      return;
    }

    setBusy(true);
    try {
      const cleanEmail = regEmail.trim().toLowerCase();
      const cleanName = regName.trim();
      const cleanBusiness = regBusiness.trim();
      const cleanPhone = regPhone.trim();
      const cleanVillage = regVillageName.trim();
      const cleanDusun = regDusun.trim();
      const cleanKecamatan = regKecamatan.trim();
      const cleanKabupaten = regKabupaten.trim();
      const cleanProvinsi = regProvinsi.trim();
      const cleanCity = cleanKabupaten || cleanKecamatan || cleanVillage || "Indonesia";
      const composedAddress = [cleanDusun, cleanVillage, cleanKecamatan, cleanKabupaten, cleanProvinsi]
        .filter(Boolean)
        .join(", ");

      if (!cleanKabupaten) {
        setError("Mohon isi Kabupaten / Kota domisili usaha Anda.");
        return;
      }

      const derivedSector = mapModelToVillageSector(regBusinessModel);
      const pickedSub = getSubSectorByCode(regSubSectorCode);
      const regSource = clientPlatform === "android" ? "android_apk" : "app_signup";

      // 1. Sync new user registration & exact 12x54 industry FIRST to Neon PostgreSQL & Publisher HQ!
      // Prevents silent local-only registration if email already exists in Neon Cloud (409).
      let syncedTrialEndsAt: string | undefined;
      let syncedTenantId: string | undefined;
      try {
        const regApiRes = await fetch("/api/auth/register-tenant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: cleanName,
            businessName: cleanBusiness,
            email: cleanEmail,
            phone: cleanPhone,
            city: cleanCity,
            address: composedAddress,
            villageName: cleanVillage,
            dusun: cleanDusun,
            kecamatan: cleanKecamatan,
            kabupaten: cleanKabupaten,
            provinsi: cleanProvinsi,
            businessSector: derivedSector,
            businessModel: regBusinessModel,
            businessSubSectorCode: pickedSub?.code || regSubSectorCode,
            businessSubSectorName: pickedSub?.name || "",
            registrationSource: regSource,
            platform: clientPlatform,
            editionId: regEdition,
            password: regPassword,
          }),
        });
        const regData = (await regApiRes.json().catch(() => null)) as {
          ok?: boolean;
          code?: string;
          error?: string;
          trialEndsAt?: string;
          tenant?: { id?: string };
        } | null;

        if (regApiRes.status === 409 || regData?.code === "EMAIL_ALREADY_REGISTERED") {
          setLoginEmail(cleanEmail);
          setMode("signin");
          setError(
            regData?.error ||
              "Email ini sudah terdaftar di WACRM Cloud. Silakan masuk menggunakan kata sandi Anda atau klik Lupa Password.",
          );
          return;
        }
        if (regApiRes.ok && regData) {
          if (regData.trialEndsAt && regEdition !== "starter") {
            syncedTrialEndsAt = regData.trialEndsAt;
          }
          if (regData.tenant?.id) {
            syncedTenantId = regData.tenant.id;
          }
        }
      } catch {
        // Offline / transient network fallback so user can still enter workspace locally
      }

      // 2. Register or refresh local commercial account mirror
      const localRes = registerLocalCommercialAccount({
        displayName: cleanName,
        businessName: cleanBusiness,
        phone: cleanPhone,
        city: cleanCity,
        address: composedAddress,
        villageName: cleanVillage,
        dusun: cleanDusun,
        kecamatan: cleanKecamatan,
        kabupaten: cleanKabupaten,
        provinsi: cleanProvinsi,
        businessSector: derivedSector,
        email: cleanEmail,
        password: regPassword,
        platform: clientPlatform,
        editionId: regEdition,
      });

      const localAccount =
        localRes.ok && localRes.account
          ? localRes.account
          : upsertLocalCommercialAccountFromCloud({
              id: syncedTenantId || `local-${Date.now()}`,
              email: cleanEmail,
              password: regPassword,
              displayName: cleanName,
              businessName: cleanBusiness,
              phone: cleanPhone,
              city: cleanCity,
              address: composedAddress,
              villageName: cleanVillage,
              dusun: cleanDusun,
              kecamatan: cleanKecamatan,
              kabupaten: cleanKabupaten,
              provinsi: cleanProvinsi,
              businessSector: derivedSector,
              role: "owner",
              editionId: regEdition,
              hasPaidLicense: false,
              licenseKey: null,
              trialEndsAt: syncedTrialEndsAt,
              platform: clientPlatform,
            });

      // 3. Also sync to Neon Cloud Better Auth if live DB configured & password >= 8 chars
      let provider: "cloud_neon" | "workspace_local" = syncedTenantId ? "cloud_neon" : "workspace_local";
      if (dbReady && regPassword.length >= 8) {
        try {
          const cloud = await authClient.signUp.email({
            name: cleanName,
            email: cleanEmail,
            password: regPassword,
          });
          if (!cloud.error) {
            provider = "cloud_neon";
          }
        } catch {
          // Local + Neon tenant registration already succeeded
        }
      }

      activateSession(
        {
          userId: syncedTenantId || localAccount.id,
          email: localAccount.email,
          displayName: localAccount.displayName,
          businessName: localAccount.businessName,
          phone: cleanPhone,
          city: cleanCity,
          address: composedAddress,
          villageName: cleanVillage,
          dusun: cleanDusun,
          kecamatan: cleanKecamatan,
          kabupaten: cleanKabupaten,
          provinsi: cleanProvinsi,
          businessSector: derivedSector,
          role: "owner",
          editionId: localAccount.editionId,
          authProvider: provider,
          hasPaidLicense: false,
          licenseKey: null,
          trialEditionId: localAccount.trialEditionId,
          usedTrialEditions: localAccount.usedTrialEditions,
          trialStartedAt: localAccount.trialStartedAt,
          trialEndsAt: syncedTrialEndsAt || localAccount.trialEndsAt,
          platform: clientPlatform,
          signedInAt: new Date().toISOString(),
        },
        {
          businessModel: regBusinessModel,
          businessSubSectorCode: pickedSub?.code || regSubSectorCode,
          businessSubSectorName: pickedSub?.name || "",
        },
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotStep1(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "request", email: forgotEmail.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        verificationCodePreview?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || `Gagal membuat kode verifikasi reset kata sandi (HTTP ${res.status}). Coba lagi beberapa saat.`);
        return;
      }
      setForgotPreviewCode(data.verificationCodePreview ?? null);
      setNotice(data.message || "Kode 6 digit berhasil dibuat.");
      setForgotStep(2);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotStep2(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (forgotStrength.score < 2) {
      setError("Kata sandi baru terlalu lemah. Gunakan minimal 8 karakter dengan huruf & angka.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          email: forgotEmail.trim(),
          code: forgotCode.trim(),
          newPassword: forgotNewPass,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Kode verifikasi salah atau kedaluwarsa.");
        return;
      }

      resetLocalCommercialPassword(forgotEmail.trim(), forgotNewPass);
      setNotice(data.message || "Kata sandi berhasil diperbarui! Silakan masuk dengan sandi baru.");
      setLoginEmail(forgotEmail.trim());
      setLoginPassword("");
      setForgotStep(1);
      setForgotCode("");
      setForgotNewPass("");
      setForgotPreviewCode(null);
      setMode("signin");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    clearCommercialSession();
    clearLegacyUnscopedLicenseStorage(adapter.tenantId);
    try {
      await authClient.signOut();
    } catch {
      // ignore if local session
    }
    setSession(null);
    setMode("signin");
    setNotice("Anda telah keluar dari sesi WACRM dengan aman.");
    router.refresh();
  }

  if (!isClient) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-xs text-slate-400">
        Memuat Portal Komersial WACRM...
      </main>
    );
  }

  if (session) {
    return (
      <WorkspaceApp
        key={session.userId || session.email}
        adapter={adapter}
        commercialUser={session}
        onCommercialSessionUpdate={(next) => {
          saveCommercialSession(next);
          setSession(next);
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#444444]">
      <CorporateNavbar activeHref="/" />

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-6 px-3 py-5 sm:gap-8 sm:px-6 sm:py-8 lg:grid-cols-12 lg:items-center lg:py-12">
        {/* LEFT COLUMN (Desktop) / SECOND ON ANDROID MOBILE so Portal Akun is immediately visible */}
        <section className="made-fade-in order-2 min-w-0 space-y-5 sm:space-y-6 lg:order-1 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#00A885]/30 bg-[#E6F7F3] px-3 py-1.5 font-heading text-[11px] font-bold text-[#008C6F] sm:px-3.5 sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#00A885]" />
              UMKM Gratis Selamanya · Trial 14h Pro · Trial 7h Enterprise
            </span>
            {clientPlatform === "android" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#222222]/20 bg-[#222222] px-3 py-1.5 font-heading text-[11px] font-bold text-[#00D4A8] sm:text-xs">
                <Smartphone className="h-3.5 w-3.5 shrink-0" /> Aplikasi Android WACRM v5.3.5
              </span>
            )}
          </div>

          <div>
            <h1 className="font-heading text-2xl font-extrabold leading-tight tracking-tight text-[#222222] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Satu Platform untuk{" "}
              <span className="text-[#00A885]">CRM AI 24/7</span>, POS QR, ERP &amp; Akuntansi PSAK 72
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#555555] sm:text-base">
              Masuk atau daftar akun email untuk menggunakan{" "}
              <strong className="text-[#222222]">Starter UMKM Gratis Selamanya</strong> tanpa batas trial, atau coba gratis{" "}
              <strong className="text-[#222222]">14 Hari Growth Pro</strong> &amp;{" "}
              <strong className="text-[#222222]">7 Hari Enterprise AI Suite</strong>{" "}
              (termasuk Pemandu Suara AI 24/7). Berlaku di Web, Desktop &amp; Aplikasi Android.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-[#00A885]/50">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E6F7F3] text-[#00A885]">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <span className="font-heading text-xs font-extrabold text-[#222222]">
                  Inbox AI + Auto Follow-Up &amp; Cross-Sell
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666]">
                Saat prospek lambat merespons, AI otomatis menyapa ulang dengan sopan &amp;
                menawarkan produk katalog lain jika batal checkout.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-[#00A885]/50">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E6F7F3] text-[#00A885]">
                  <QrCode className="h-4 w-4" />
                </span>
                <span className="font-heading text-xs font-extrabold text-[#222222]">
                  POS &amp; Label QR Terisi Otomatis
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666]">
                Pelanggan kirim pesanan + alamat di chat, AI langsung mengisi Invoice POS, ongkir
                kurir &amp; Label QR siap cetak Bluetooth/USB/WiFi.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-[#00A885]/50">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E6F7F3] text-[#00A885]">
                  <Package className="h-4 w-4" />
                </span>
                <span className="font-heading text-xs font-extrabold text-[#222222]">
                  ERP Multi-Gudang FIFO &amp; Kurir Multi-Tarif
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666]">
                Foto produk Card Picture, manajemen Supplier lengkap, stok FIFO real-time, dan
                multi-tarif Kurir Ekspedisi terintegrasi.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs transition hover:border-[#00A885]/50">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E6F7F3] text-[#00A885]">
                  <Bot className="h-4 w-4" />
                </span>
                <span className="font-heading text-xs font-extrabold text-[#222222]">
                  Akuntansi PSAK 72 &amp; Aktivasi License Key
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666]">
                Jurnal double-entry otomatis, Neraca, Laba Rugi, PPN 11%, Studio SEO &amp; upgrade
                edisi instan dengan License Key resmi.
              </p>
            </div>
          </div>

          {/* Official Legal, Trust & Privacy Compliance Card (UU PDP No. 27/2022 · Meta API · Google Play) */}
          <div className="rounded-xl border border-[#00A885]/35 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F7F3] text-[#00A885]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <div className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#222222]">
                    Aplikasi Komersial Resmi &amp; Patuh Hukum (UU PDP No. 27/2022)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#555555]">
                    Dilindungi isolasi data multi-tenant PostgreSQL RLS, enkripsi AES-256-GCM, serta
                    kebijakan perlindungan &amp; penghapusan data transparan untuk audit{" "}
                    <strong>Google Play</strong> dan <strong>Meta WhatsApp Cloud API</strong>.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    <a
                      href="/privacy"
                      className="inline-flex max-w-full items-center gap-1 break-all rounded bg-[#E6F7F3] px-2.5 py-1 font-mono text-[10px] font-bold text-[#008C6F] transition hover:bg-[#00A885] hover:text-white sm:text-[11px]"
                    >
                      https://wacrm-commercial.dwahyudi8377.workers.dev/privacy
                    </a>
                    <a href="/terms" className="font-semibold text-[#555555] hover:text-[#00A885] hover:underline">
                      Syarat &amp; Ketentuan
                    </a>
                    <span className="text-zinc-300">·</span>
                    <a href="/refund" className="font-semibold text-[#555555] hover:text-[#00A885] hover:underline">
                      Kebijakan Refund
                    </a>
                  </div>
                </div>
              </div>
              <a
                href="/privacy"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded bg-[#222222] px-4 py-2.5 font-heading text-[11px] font-extrabold uppercase tracking-wider text-white transition hover:bg-[#00A885]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#00D4A8]" />
                Kebijakan Privasi
              </a>
            </div>
          </div>

          {/* Transparent Editions & Revised Trial Matrix */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
              <h2 className="flex items-center gap-2 font-heading text-xs font-extrabold uppercase tracking-wider text-[#222222]">
                <Crown className="h-4 w-4 text-[#00A885]" /> 4 Edisi Resmi &amp; Aturan Gratis / Trial
              </h2>
              <span className="text-[11px] font-semibold text-[#008C6F]">
                Aktivasi &amp; upgrade instan via License Key
              </span>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {APP_EDITIONS.map((ed) => (
                <div
                  key={ed.id}
                  className={`rounded-lg border p-3 text-xs transition ${
                    ed.id === "enterprise"
                      ? "border-[#00A885] bg-[#E6F7F3]/60"
                      : ed.id === "starter"
                        ? "border-zinc-200 bg-[#F5F5F5]/80"
                        : "border-zinc-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading font-extrabold text-[#222222]">{ed.name}</span>
                    <span className="font-heading font-extrabold text-[#00A885]">
                      {ed.id === "starter"
                        ? "Gratis Selamanya"
                        : `${formatIdr(ed.monthlyPriceIdr)}/bln`}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#666666]">{ed.tagline}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold text-[#444444]">
                    <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5">
                      {ed.limits.maxAgents < 0 ? "∞" : ed.limits.maxAgents} Agen
                    </span>
                    <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5">
                      {ed.limits.maxContacts < 0 ? "∞" : ed.limits.maxContacts.toLocaleString("id-ID")} Kontak
                    </span>
                    <span className="rounded bg-[#222222] px-1.5 py-0.5 text-white">
                      {ed.id === "starter"
                        ? "Gratis Selamanya"
                        : ed.id === "pro"
                          ? `Trial ${TRIAL_DURATION_DAYS} Hari`
                          : ed.id === "enterprise"
                            ? "Trial 7 Hari"
                            : "Khusus License Key"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (Desktop) / FIRST ON ANDROID MOBILE: Commercial Sign Up / Sign In / Forgot Password */}
        <section className="made-fade-in order-1 min-w-0 lg:order-2 lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
            {/* Dark Charcoal Brand Top Accent Strip */}
            <div className="flex items-center justify-between bg-[#222222] px-4 py-3 text-white sm:px-6 sm:py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded bg-[#00A885] font-heading text-xs font-extrabold text-white">
                  W
                </span>
                <span className="font-heading text-xs font-bold uppercase tracking-wider">
                  Portal Akun WACRM
                </span>
              </div>
              <span className="rounded-full bg-[#00A885]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#00D4A8]">
                v5.3.5
              </span>
            </div>

            <div className="p-4 sm:p-6">
              {/* Mode Switcher Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-[#F5F5F5] p-1 font-heading text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setNotice(null);
                  }}
                  className={`rounded-md py-2 transition ${
                    mode === "signup"
                      ? "bg-[#00A885] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#222222]"
                  }`}
                >
                  Daftar Gratis
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                    setNotice(null);
                  }}
                  className={`rounded-md py-2 transition ${
                    mode === "signin"
                      ? "bg-[#00A885] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#222222]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setNotice(null);
                  }}
                  className={`rounded-md py-2 transition ${
                    mode === "forgot"
                      ? "bg-[#00A885] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#222222]"
                  }`}
                >
                  Lupa Sandi
                </button>
              </div>

              {error && (
                <div className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}
              {notice && (
                <div className="mt-4 rounded-lg border border-[#00A885]/40 bg-[#E6F7F3] px-3.5 py-2.5 text-xs font-medium text-[#006B54]">
                  {notice}
                </div>
              )}

              {/* SIGN UP FORM */}
              {mode === "signup" && (
                <form onSubmit={(e) => void handleSignUp(e)} className="mt-5 space-y-3.5">
                  <div>
                    <h2 className="font-heading text-lg font-extrabold text-[#222222]">
                      Daftar Starter UMKM Gratis / Trial Pro &amp; Enterprise
                    </h2>
                    <p className="mt-0.5 text-xs text-[#666666]">
                      Starter UMKM gratis selamanya, atau pilih Trial {TRIAL_DURATION_DAYS} Hari Growth Pro / 7 Hari Enterprise AI di Web &amp; Android APK.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#333333]">
                      Nama Lengkap *
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Contoh: Budi Santoso"
                        className="made-input mt-1"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#333333]">
                      Nama Toko / Perusahaan / Usaha *
                      <input
                        type="text"
                        required
                        value={regBusiness}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRegBusiness(val);
                          if (!regModelManuallyPicked) {
                            const sub = inferSubSectorFromText(val);
                            if (sub) {
                              setRegBusinessModel(sub.parentModelId);
                              setRegSubSectorCode(sub.code);
                            } else {
                              const detected = inferBusinessModelFromText({ businessName: val });
                              setRegBusinessModel(detected.modelId);
                              const firstSub = getSubSectorsByModelId(detected.modelId)[0];
                              if (firstSub) setRegSubSectorCode(firstSub.code);
                            }
                          }
                        }}
                        placeholder="Contoh: Berkah Laundry / Apotek Sehat / PT. Media Info"
                        className="made-input mt-1"
                      />
                    </label>

                    <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 sm:col-span-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#007A61]">
                        Spesifikasi Bidang Usaha (Sinkron Otomatis ke Publisher HQ)
                      </div>
                      <label className="block text-xs font-semibold text-[#333333]">
                        1. Kelompok Sektor Usaha (12 Grup) *
                        <select
                          value={regBusinessModel}
                          onChange={(e) => {
                            const nextModel = e.target.value as BusinessModelId;
                            setRegBusinessModel(nextModel);
                            setRegModelManuallyPicked(true);
                            const firstSub = getSubSectorsByModelId(nextModel)[0];
                            setRegSubSectorCode(firstSub?.code ?? "");
                          }}
                          className="made-input mt-1"
                        >
                          {INDUSTRY_PARENT_GROUPS.map((grp) => (
                            <option key={grp.templateCode} value={grp.modelId}>
                              {grp.groupLabel}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-xs font-semibold text-[#333333]">
                        2. Jenis Usaha Spesifik (Sub-Bidang Usaha) *
                        <select
                          value={regSubSectorCode}
                          onChange={(e) => {
                            setRegSubSectorCode(e.target.value);
                            setRegModelManuallyPicked(true);
                          }}
                          className="made-input mt-1"
                        >
                          {getSubSectorsByModelId(regBusinessModel).map((sub) => (
                            <option key={sub.code} value={sub.code}>
                              [{sub.code}] {sub.name}
                            </option>
                          ))}
                        </select>
                        <span className="mt-1 block text-[11px] font-medium text-[#008C6F]">
                          {getSubSectorByCode(regSubSectorCode)?.description ??
                            "Starter UMKM memakai mode standar. Begitu upgrade & pembayaran diverifikasi di Publisher HQ, fitur Android & Desktop langsung otomatis menyesuaikan jenis usaha spesifik ini."}
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#333333]">
                      Email Bisnis / Pribadi *
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="nama@usahaanda.id"
                        className="made-input mt-1"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#333333]">
                      No. WhatsApp (Opsional)
                      <div className="relative mt-1">
                        <Phone className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#888888]" />
                        <input
                          type="tel"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="made-input !pl-9"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-[#F9FBFA] p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#007A61]">
                      Domisili Usaha
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-[#333333]">
                        Kabupaten / Kota *
                        <input
                          required
                          value={regKabupaten}
                          onChange={(e) => setRegKabupaten(e.target.value)}
                          placeholder="Contoh: Kota Surabaya / Kab. Kediri / Jakarta Selatan"
                          className="made-input mt-1"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-[#333333]">
                        Provinsi
                        <input
                          value={regProvinsi}
                          onChange={(e) => setRegProvinsi(e.target.value)}
                          placeholder="Contoh: Jawa Timur / DKI Jakarta"
                          className="made-input mt-1"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-[#333333]">
                        Kecamatan (Opsional)
                        <input
                          value={regKecamatan}
                          onChange={(e) => setRegKecamatan(e.target.value)}
                          placeholder="Contoh: Kec. Wates / Kec. Tebet"
                          className="made-input mt-1"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-[#333333]">
                        Desa / Kelurahan (Opsional)
                        <input
                          value={regVillageName}
                          onChange={(e) => setRegVillageName(e.target.value)}
                          placeholder="Contoh: Desa Sukorejo / Kel. Mojoroto"
                          className="made-input mt-1"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-[#333333] sm:col-span-2">
                        Alamat Lengkap / Jalan / Dusun (Opsional)
                        <input
                          value={regDusun}
                          onChange={(e) => setRegDusun(e.target.value)}
                          placeholder="Contoh: Jl. Merdeka No. 12 / Dusun Krajan"
                          className="made-input mt-1"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#333333]">
                      Pilih Paket Mulai Anda *
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 text-[11px] min-[380px]:grid-cols-3">
                      {(
                        [
                          { id: "starter", title: "Starter UMKM", sub: "Gratis Selamanya" },
                          { id: "pro", title: "Growth Pro", sub: "Trial 14 Hari" },
                          { id: "enterprise", title: "Enterprise AI", sub: "Trial 7 Hari" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRegEdition(opt.id)}
                          className={`rounded-lg border px-2 py-2 text-left transition ${
                            regEdition === opt.id
                              ? "border-[#00A885] bg-[#E6F7F3] text-[#222222]"
                              : "border-zinc-200 bg-[#F5F5F5] text-[#555555] hover:border-zinc-300"
                          }`}
                        >
                          <div className="font-heading font-extrabold">{opt.title}</div>
                          <div className="text-[10px] font-semibold text-[#008C6F]">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block text-xs font-semibold text-[#333333]">
                    Kata Sandi *
                    <div className="relative mt-1">
                      <input
                        type={showRegPass ? "text" : "password"}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 8 karakter (huruf besar, angka & simbol)"
                        className="made-input !pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass((v) => !v)}
                        aria-label={showRegPass ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                        className="absolute top-2 right-2 rounded p-1.5 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                      >
                        {showRegPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {regPassword.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex gap-1">
                          {[1, 2, 3, 4].map((lvl) => (
                            <span
                              key={lvl}
                              className={`h-1.5 flex-1 rounded-full ${
                                regStrength.score >= lvl
                                  ? regStrength.score >= 3
                                    ? "bg-[#00A885]"
                                    : "bg-amber-400"
                                  : "bg-zinc-200"
                              }`}
                            />
                          ))}
                        </div>
                        <div className="text-[11px] text-[#666666]">
                          Kekuatan sandi:{" "}
                          <strong className="text-[#222222]">{regStrength.label}</strong>
                        </div>
                      </div>
                    )}
                  </label>

                  <label className="block text-xs font-semibold text-[#333333]">
                    Konfirmasi Kata Sandi *
                    <div className="relative mt-1">
                      <input
                        type={showRegConfirm ? "text" : "password"}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={regConfirm}
                        onChange={(e) => setRegConfirm(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="made-input !pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirm((v) => !v)}
                        aria-label={showRegConfirm ? "Sembunyikan konfirmasi sandi" : "Lihat konfirmasi sandi"}
                        className="absolute top-2 right-2 rounded p-1.5 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                      >
                        {showRegConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>

                  <div className="rounded-lg border border-[#00A885]/30 bg-[#E6F7F3] p-3 text-[11px] text-[#006B54]">
                    <div className="flex items-center gap-1.5 font-heading font-bold">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#00A885]" />
                      {regEdition === "starter"
                        ? "Paket Pilihan: Starter UMKM — Gratis Selamanya (Tanpa Batas Trial)"
                        : regEdition === "pro"
                          ? `Paket Pilihan: Trial Gratis ${TRIAL_DURATION_DAYS} Hari Growth Pro`
                          : "Paket Pilihan: Trial Gratis 7 Hari Enterprise AI Suite (Full Suara 24/7)"}
                    </div>
                    <p className="mt-1 text-[#005B47]">
                      {regEdition === "starter"
                        ? "Wajib daftar agar data usaha aman. Termasuk Inbox AI Dasar, POS QR, Master Data, FAQ AI & 2 Agen AI selamanya gratis."
                        : "Setelah masa trial selesai tanpa License Key, data usaha tetap aman & akun otomatis kembali ke Starter UMKM (Gratis Selamanya)."}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#00A885] px-4 py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#008C6F] disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4" />
                    {busy
                      ? "Mendaftarkan Akun..."
                      : regEdition === "starter"
                        ? "Daftar Starter UMKM Gratis Selamanya"
                        : regEdition === "pro"
                          ? `Mulai Trial ${TRIAL_DURATION_DAYS} Hari Growth Pro`
                          : "Mulai Trial 7 Hari Enterprise AI"}
                  </button>
                </form>
              )}

              {/* SIGN IN FORM */}
              {mode === "signin" && (
                <form onSubmit={(e) => void handleSignIn(e)} className="mt-5 space-y-4">
                  <div>
                    <h2 className="font-heading text-lg font-extrabold text-[#222222]">
                      Masuk ke Ruang Kerja WACRM
                    </h2>
                    <p className="mt-0.5 text-xs text-[#666666]">
                      Gunakan email yang sudah terdaftar untuk melanjutkan sesi Trial UMKM atau Lisensi aktif Anda.
                    </p>
                  </div>

                  <label className="block text-xs font-semibold text-[#333333]">
                    Email Akun
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#888888]" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="nama@usahaanda.id"
                        className="made-input !pl-9"
                      />
                    </div>
                  </label>

                  <label className="block text-xs font-semibold text-[#333333]">
                    <div className="flex items-center justify-between">
                      <span>Kata Sandi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("forgot");
                          setForgotEmail(loginEmail);
                          setError(null);
                        }}
                        className="text-[11px] font-bold text-[#00A885] hover:underline"
                      >
                        Lupa password?
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#888888]" />
                      <input
                        type={showLoginPass ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="made-input !pr-11 !pl-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass((v) => !v)}
                        aria-label={showLoginPass ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                        className="absolute top-2 right-2 rounded p-1.5 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                      >
                        {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#00A885] px-4 py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#008C6F] disabled:opacity-60"
                  >
                    {busy ? "Memverifikasi Akun..." : "Masuk ke Aplikasi"}
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  {/* Biometric Login (Fingerprint / Face ID / 6-Digit Quick PIN) */}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBiometricSignIn()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#00A885]/40 bg-[#E6F7F3] px-4 py-2.5 font-heading text-xs font-extrabold text-[#008C6F] transition hover:bg-[#d5f2eb] disabled:opacity-60"
                  >
                    <Fingerprint className="h-4 w-4 text-[#00A885]" />
                    {enrolledBiometric
                      ? enrolledBiometric.method === "device_pin"
                        ? `Masuk Cepat PIN 6-Digit (${enrolledBiometric.displayName})`
                        : `Masuk Cepat Sidik Jari / Face ID (${enrolledBiometric.displayName})`
                      : biometricCap?.available
                        ? `Masuk dengan ${biometricCap.label}`
                        : "Masuk dengan Sidik Jari / Face Recognition"}
                  </button>
                  {showPinLogin && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#00A885]/35 bg-[#F5F5F5] p-2.5">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={quickPin}
                        onChange={(e) => setQuickPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="PIN 6 Digit"
                        className="made-input flex-1 text-center font-mono text-sm tracking-[0.35em]"
                      />
                      <button
                        type="button"
                        disabled={busy || quickPin.length < 4}
                        onClick={() => void handleBiometricSignIn(quickPin)}
                        className="rounded bg-[#222222] px-3.5 py-2.5 font-heading text-xs font-extrabold text-white hover:bg-[#00A885] disabled:opacity-50"
                      >
                        Buka
                      </button>
                    </div>
                  )}
                  <p className="text-center text-[10px] text-[#797979]">
                    {enrolledBiometric
                      ? enrolledBiometric.method === "device_pin"
                        ? `Kunci Cepat PIN aktif untuk ${enrolledBiometric.email} · tanpa ketik sandi panjang`
                        : `Biometrik aktif untuk ${enrolledBiometric.email} · 1 sentuhan tanpa ketik sandi`
                      : "Tips HP: Setelah login pertama, aktifkan Login Biometrik (Sidik Jari / Face ID) di menu Pengaturan."}
                  </p>

                  <div className="rounded-lg border border-zinc-200 bg-[#F5F5F5] p-3 text-center text-xs text-[#666666]">
                    Belum punya akun?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signup");
                        setError(null);
                      }}
                      className="font-bold text-[#00A885] hover:underline"
                    >
                      Daftar Starter UMKM Gratis Selamanya →
                    </button>
                  </div>
                </form>
              )}

              {/* FORGOT PASSWORD 2-STEP FLOW */}
              {mode === "forgot" && (
                <div className="mt-5 space-y-4">
                  <div>
                    <h2 className="font-heading text-lg font-extrabold text-[#222222]">
                      Reset Kata Sandi
                    </h2>
                    <p className="mt-0.5 text-xs text-[#666666]">
                      Verifikasi 2 langkah dengan kode OTP 6 digit sekali pakai (kedaluwarsa 15 menit).
                    </p>
                  </div>

                  <p className="rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700">
                    Tidak menerima kode? Periksa folder Spam dan alamat email, lalu coba lagi setelah satu menit.
                    Jika layanan bermasalah, hubungi dukungan resmi WACRM melalui kanal yang sudah Anda kenal untuk verifikasi identitas.
                    Jangan berikan OTP atau kata sandi kepada siapa pun, termasuk admin.
                  </p>
                  {forgotStep === 1 ? (
                    <form onSubmit={(e) => void handleForgotStep1(e)} className="space-y-3.5">
                      <label className="block text-xs font-semibold text-[#333333]">
                        Email Terdaftar
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="nama@usahaanda.id"
                          className="made-input mt-1.5"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#00A885] px-4 py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#008C6F] disabled:opacity-60"
                      >
                        <KeyRound className="h-4 w-4" />
                        {busy ? "Membuat Kode OTP..." : "Kirim Kode Verifikasi 6 Digit"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleForgotStep2(e)} className="space-y-3.5">
                      {forgotPreviewCode && (
                        <div className="rounded-lg border border-[#00A885]/40 bg-[#E6F7F3] p-3 text-xs text-[#006B54]">
                          <div className="font-bold">Kode Verifikasi OTP Anda:</div>
                          <div className="mt-1 font-mono text-lg font-extrabold tracking-widest text-[#222222]">
                            {forgotPreviewCode}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#006B54]/80">
                            (Mode pratinjau lokal — produksi mengirim langsung via email OTP)
                          </div>
                        </div>
                      )}

                      <label className="block text-xs font-semibold text-[#333333]">
                        Kode OTP 6 Digit
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={forgotCode}
                          onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="123456"
                          className="made-input mt-1 font-mono text-base tracking-widest"
                        />
                      </label>

                      <label className="block text-xs font-semibold text-[#333333]">
                        Kata Sandi Baru
                        <div className="relative mt-1">
                          <input
                            type={showForgotPass ? "text" : "password"}
                            required
                            minLength={8}
                            value={forgotNewPass}
                            onChange={(e) => setForgotNewPass(e.target.value)}
                            placeholder="Minimal 8 karakter kuat"
                            className="made-input !pr-11"
                          />
                          <button
                            type="button"
                            onClick={() => setShowForgotPass((v) => !v)}
                            aria-label={showForgotPass ? "Sembunyikan sandi baru" : "Lihat sandi baru"}
                            className="absolute top-2 right-2 rounded p-1.5 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                          >
                            {showForgotPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {forgotNewPass.length > 0 && (
                          <div className="mt-1 text-[11px] text-[#666666]">
                            Kekuatan: <strong className="text-[#222222]">{forgotStrength.label}</strong>
                          </div>
                        )}
                      </label>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setForgotStep(1)}
                          className="rounded border border-zinc-300 bg-white px-3 py-2.5 text-xs font-bold text-[#444444] hover:bg-zinc-50"
                        >
                          Kembali
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded bg-[#00A885] px-4 py-2.5 font-heading text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#008C6F] disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {busy ? "Menyimpan Sandi..." : "Simpan Kata Sandi Baru"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              <div className="mt-5 space-y-2 border-t border-zinc-200 pt-3 text-[11px] text-[#666666]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#00A885]" />
                    Enkripsi TLS 1.3 &amp; AES-256-GCM
                  </span>
                  <span className="font-mono text-[#888888]">WACRM v5.3.5</span>
                </div>
                <p className="text-center text-[10px] leading-relaxed text-[#666666]">
                  Dengan mendaftar atau masuk, Anda menyetujui{" "}
                  <a
                    href="https://wacrm-commercial.dwahyudi8377.workers.dev/privacy"
                    className="font-bold text-[#008C6F] underline hover:text-[#00A885]"
                  >
                    Kebijakan Privasi (UU PDP No. 27/2022)
                  </a>
                  ,{" "}
                  <a href="/terms" className="font-semibold text-[#444444] hover:text-[#00A885] hover:underline">
                    Syarat &amp; Ketentuan
                  </a>
                  , dan{" "}
                  <a href="/refund" className="font-semibold text-[#444444] hover:text-[#00A885] hover:underline">
                    Kebijakan Refund
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <CorporateFooter />
    </div>
  );
}
