import { isCloud } from "@/lib/config";
import { useLicense } from "@/ee/hooks/use-license";

export const useIsCloudEE = () => {
  const { hasLicenseKey } = useLicense();
  // Self-hosted deployments have full access to all features
  if (!isCloud()) return true;
  return isCloud() || !!hasLicenseKey;
};