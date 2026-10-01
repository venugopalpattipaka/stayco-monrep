import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

export default function useSearchMapNavigation() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const mapOpen = params.get("map") === "1";
  const setMapOpen = (open: boolean) => {
    if (open === mapOpen) return;
    const next = new URLSearchParams(params);
    if (open) {
      next.set("map", "1");
      navigate(
        { search: `?${next}`, hash: location.hash },
        {
          state: { ...location.state, searchMapEntry: true },
          preventScrollReset: true,
        },
      );
    } else if (location.state?.searchMapEntry) {
      navigate(-1);
    } else {
      // Direct map links have no preceding search entry to return to.
      next.delete("map");
      navigate(
        { search: next.size ? `?${next}` : "", hash: location.hash },
        {
          replace: true,
          state: location.state,
          preventScrollReset: true,
        },
      );
    }
  };
  return { mapOpen, setMapOpen };
}
