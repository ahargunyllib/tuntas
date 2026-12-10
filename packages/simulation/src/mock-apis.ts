import { klinikSehatSentosaMockApi } from "./businesses/klinik-sehat-sentosa/mock-api.ts";
import { rumahRapiMockApi } from "./businesses/rumah-rapi/mock-api.ts";
import { tagihinMockApi } from "./businesses/tagihin/mock-api.ts";
import type { MockApi } from "./mock-api/tool.ts";

export const SIMULATED_MOCK_APIS: MockApi[] = [
  rumahRapiMockApi,
  tagihinMockApi,
  klinikSehatSentosaMockApi,
];
