import { z } from "zod";

const ukPostcodeAreas = new Set(
  `AB AL B BA BB BD BH BL BN BR BS BT CA CB CF CH CM CO CR CT CV CW DA DD DE DG DH DL DN DT DY
   E EC EH EN EX FK FY G GL GU HA HD HG HP HR HS HU HX IG IP IV KA KT KW KY L LA LD LE LL LN
   LS LU M ME MK ML N NE NG NN NP NR NW OL OX PA PE PH PL PO PR RG RH RM S SA SE SG SK SL SM
   SN SO SP SR SS ST SW SY TA TD TF TN TQ TR TS TW UB W WA WC WD WF WN WR WS WV YO ZE`.split(/\s+/),
);

export const deliveryPostcodeSchema = z
  .string()
  .trim()
  .max(10)
  .transform((value) => value.toUpperCase().replaceAll(" ", ""))
  .refine((value) => {
    const match = /^([A-Z]{1,2})[0-9][A-Z0-9]?[0-9][A-Z]{2}$/.exec(value);
    return match !== null && ukPostcodeAreas.has(match[1]);
  })
  .transform((value) => `${value.slice(0, -3)} ${value.slice(-3)}`);

const addressLine = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\u0000-\u001f\u007f]+$/u);

export const deliveryAddressSchema = z
  .object({
    name: addressLine,
    line1: addressLine,
    line2: z
      .string()
      .trim()
      .max(100)
      .regex(/^[^\u0000-\u001f\u007f]*$/u)
      .default(""),
    city: addressLine,
    postcode: deliveryPostcodeSchema,
    country: z.literal("GB"),
  })
  .strict();

export type DeliveryAddress = z.output<typeof deliveryAddressSchema>;
