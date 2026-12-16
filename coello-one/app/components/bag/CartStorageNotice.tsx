"use client";

import { Alert, Typography } from "antd";
import { useTranslations } from "@/localization/useTranslations";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";
import { SUPPORT_EMAIL } from "@config/support";

export function CartStorageNotice() {
  const status = useCartStorageStatus();
  const copy = useTranslations("bag").storage;
  if (status === "ready") return null;
  return (
    <Alert
      type={status === "error" ? "error" : "info"}
      showIcon
      title={copy[status]}
      description={
        status === "error" ? (
          <Typography.Link href={`mailto:${SUPPORT_EMAIL}`}>{copy.support}</Typography.Link>
        ) : null
      }
    />
  );
}
