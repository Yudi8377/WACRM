// Pure (client-safe) mapping from the 12-group business model + sub-sector to the
// 7-sector village UMKM taxonomy. Shared by WACRM server routes and the settings UI.
/**
 * Automatically maps the 12-group BusinessModelId + optional sub-sector code to the
 * 7-sector Village UMKM Census taxonomy so registrants never face conflicting dropdowns.
 */
export function mapBusinessModelToVillageSector(
  businessModel?: string,
  subSectorCode?: string,
):
  | "pertanian"
  | "peternakan_perikanan"
  | "olahan_pangan"
  | "kerajinan_konveksi"
  | "perdagangan_warung"
  | "jasa_wisata"
  | "bumdes_koperasi" {
  const code = (subSectorCode || "").toUpperCase();
  if (code === "TPL-AGR-10B") return "peternakan_perikanan";
  if (code === "TPL-AGR-10C" || code === "TPL-AGR-10D") return "bumdes_koperasi";
  if (code === "TPL-AGR-10A") return "pertanian";
  if (code === "TPL-GRC-02D" || code === "TPL-RTL-12B" || code === "TPL-B2B-11C") {
    return "kerajinan_konveksi";
  }

  switch (businessModel) {
    case "fnb_catering":
      return "olahan_pangan";
    case "agribusiness_coop":
      return "pertanian";
    case "custom_manufacturing":
    case "manufacturing_production":
      return "kerajinan_konveksi";
    case "construction_property":
    case "professional_services":
    case "media_agency":
    case "media_publishing":
    case "clinic_service_booking":
    case "healthcare_clinic":
    case "service_appointment":
    case "rental_hospitality":
    case "education_training":
    case "travel_logistics":
    case "logistics_fleet":
      return "jasa_wisata";
    case "b2b_distributor":
    case "retail_trade":
    default:
      return "perdagangan_warung";
  }
}

