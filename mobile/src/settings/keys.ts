export const pensionQueryKey = (pensionId: string) => ['pension', pensionId] as const;
export const membersQueryKey = (pensionId: string) => ['members', pensionId] as const;
export const invitesQueryKey = (pensionId: string) => ['invites', pensionId] as const;
