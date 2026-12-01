export type CustomerStatus = "active" | "inactive";

export const CUSTOMER_STATUS_OPTIONS = [
    {
        value: "active",
        label: "Active",
    },
    {
        value: "inactive",
        label: "Inactive",
    },
] as const;