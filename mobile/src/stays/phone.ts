export const callUrl = (e164: string): string => `tel:${e164}`;

export const whatsAppUrl = (e164: string): string => `https://wa.me/${e164.replace(/\D/g, '')}`;
