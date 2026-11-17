import { useFeaturedProperties } from "@/hooks/useProperties";
import FeaturedProperties from "./FeaturedProperties";

export default function FeaturedPropertiesWithData() {
  const { data, isLoading } = useFeaturedProperties(4);
  return <FeaturedProperties properties={data ?? []} loading={isLoading} />;
}
