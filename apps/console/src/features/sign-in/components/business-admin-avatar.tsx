import type { BusinessAdmin } from "@tuntas/contracts";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/shared/components/ui/avatar";

const initialsOf = (name: string) =>
  name
    .split(/\s+/u)
    .filter((part) => part !== "")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

export const BusinessAdminAvatar = ({
  businessAdmin,
}: {
  businessAdmin: BusinessAdmin;
}) => (
  <Avatar>
    {businessAdmin.image === null ? null : (
      <AvatarImage
        alt=""
        referrerPolicy="no-referrer"
        src={businessAdmin.image}
      />
    )}
    <AvatarFallback>{initialsOf(businessAdmin.name) || "?"}</AvatarFallback>
  </Avatar>
);
