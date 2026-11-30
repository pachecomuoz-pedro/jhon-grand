import Stack from "@mui/material/Stack";
import type { Metadata } from "next";
import { PasswordForm } from "@/features/account/PasswordForm";
import { ProfileForm } from "@/features/account/ProfileForm";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function AccountPage() {
  return (
    <Stack gap={3} sx={{ maxWidth: 640 }}>
      <ProfileForm />
      <PasswordForm />
    </Stack>
  );
}
