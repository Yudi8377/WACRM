import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "wacrm-enterprise-website",
    version: "5.3.5",
    legalEntity: {
      owner: "Dwi Wahyudi",
      nib: "0501230020535",
      kbli: "62090",
      kbliTitle: "Aktivitas Teknologi Informasi dan Jasa Komputer Lainnya",
      city: "Kota Mojokerto, Jawa Timur 61316",
    },
    uiSystem: "made-corporate-adaptive",
    licenseModel: "pure-free-no-copyright-original-code",
    zeroPublicClientAppLink: true,
    publisherPortal:
      process.env.NEXT_PUBLIC_PUBLISHER_HQ_URL || "https://wacrm-publisher-hq.vercel.app",
    timestamp: new Date().toISOString(),
  });
}
