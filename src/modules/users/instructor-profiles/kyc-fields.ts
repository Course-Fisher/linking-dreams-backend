export type KycFieldType = 'text' | 'date' | 'select';

export interface KycField {
  key: string;
  label: string;
  type: KycFieldType;
  required: boolean;
  options?: readonly string[];
}

export interface KycIdType {
  value: string;
  label: string;
  requiresBackImage: boolean;
  fields: readonly KycField[];
}

export const KYC_ID_TYPES = [
  {
    value: 'citizenship',
    label: 'Citizenship certificate',
    requiresBackImage: true,
    fields: [
      {
        key: 'issuingDistrict',
        label: 'Issuing district',
        type: 'text',
        required: true,
      },
      { key: 'issueDate', label: 'Issue date', type: 'date', required: true },
    ],
  },
  {
    value: 'passport',
    label: 'Passport',
    requiresBackImage: false,
    fields: [
      {
        key: 'issuingCountry',
        label: 'Issuing country',
        type: 'text',
        required: true,
      },
      { key: 'expiryDate', label: 'Expiry date', type: 'date', required: true },
    ],
  },
  {
    value: 'national_id',
    label: 'National ID card',
    requiresBackImage: true,
    fields: [
      { key: 'issueDate', label: 'Issue date', type: 'date', required: false },
    ],
  },
  {
    value: 'driving_license',
    label: 'Driving licence',
    requiresBackImage: true,
    fields: [
      {
        key: 'licenceCategory',
        label: 'Licence category',
        type: 'select',
        required: true,
        options: ['A', 'B', 'C', 'D', 'E'],
      },
      { key: 'expiryDate', label: 'Expiry date', type: 'date', required: true },
    ],
  },
] as const satisfies readonly KycIdType[];

export type KycIdTypeValue = (typeof KYC_ID_TYPES)[number]['value'];

export const KYC_ID_TYPE_VALUES = KYC_ID_TYPES.map((t) => t.value);

export function findKycIdType(value: string | null | undefined) {
  return KYC_ID_TYPES.find((t) => t.value === value);
}
