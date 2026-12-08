import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export type Role = 'ADMIN' | 'EDITOR' | 'VIEWER';

export interface User {
  id: number;
  login: string;
  fullName: string;
  role: Role;
  isActive?: boolean;
  createdAt?: string;
}

export interface PlanListItem {
  id: number;
  specialty: string;
  academicYear: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  elementsCount: number;
}

export interface Hour {
  semester: number;
  hours: number;
}

export interface Attestation {
  semester: number;
  kind: string;
  raw?: string | null;
}

export interface Element {
  id: number;
  parentId: number | null;
  code: string;
  name: string;
  typeId: number | null;
  subtypeId: number | null;
  type?: { id: number; code: string; name: string } | null;
  subtype?: { id: number; code: string; name: string } | null;
  totalHours: number;
  sortOrder: number;
  hours: Hour[];
  attestations: Attestation[];
}

export interface PlanDetail {
  id: number;
  specialty: string;
  academicYear: string;
  isArchived: boolean;
  elements: Element[];
}

export interface DictType {
  id: number;
  code: string;
  name: string;
  sortOrder: number;
  usedCount?: number;
}

export interface DictSubtype {
  id: number;
  typeId: number;
  code: string;
  name: string;
  sortOrder: number;
  usedCount?: number;
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api',
    prepareHeaders: (headers) => {
      const token = localStorage.getItem('token');
      if (token) headers.set('authorization', `Bearer ${token}`);
      return headers;
    },
  }),
  tagTypes: ['Plans', 'Plan', 'Dict', 'Users', 'History'],
  endpoints: (build) => ({
    login: build.mutation<{ accessToken: string; user: User }, { login: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    getPlans: build.query<PlanListItem[], { search?: string; archived?: string }>({
      query: (params) => ({ url: '/plans', params }),
      providesTags: ['Plans'],
    }),
    getPlan: build.query<PlanDetail, number>({
      query: (id) => `/plans/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Plan', id }],
    }),
    createPlan: build.mutation<{ id: number }, { specialty: string; academicYear: string }>({
      query: (body) => ({ url: '/plans', method: 'POST', body }),
      invalidatesTags: ['Plans'],
    }),
    updatePlan: build.mutation<unknown, { id: number; patch: Record<string, unknown> }>({
      query: ({ id, patch }) => ({ url: `/plans/${id}`, method: 'PATCH', body: patch }),
      invalidatesTags: ['Plans', 'Plan'],
    }),
    deletePlan: build.mutation<unknown, number>({
      query: (id) => ({ url: `/plans/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Plans'],
    }),
    copyPlan: build.mutation<{ id: number }, number>({
      query: (id) => ({ url: `/plans/${id}/copy`, method: 'POST' }),
      invalidatesTags: ['Plans'],
    }),
    getHistory: build.query<any[], number>({
      query: (id) => `/plans/${id}/history`,
      providesTags: ['History'],
    }),

    createElement: build.mutation<
      Element,
      { planId: number; data: Record<string, unknown> }
    >({
      query: ({ planId, data }) => ({ url: `/plans/${planId}/elements`, method: 'POST', body: data }),
      invalidatesTags: (_r, _e, a) => [{ type: 'Plan', id: a.planId }],
    }),
    updateElement: build.mutation<unknown, { id: number; patch: Record<string, unknown> }>({
      query: ({ id, patch }) => ({ url: `/elements/${id}`, method: 'PATCH', body: patch }),
    }),
    deleteElement: build.mutation<unknown, number>({
      query: (id) => ({ url: `/elements/${id}`, method: 'DELETE' }),
    }),
    saveHours: build.mutation<unknown, { id: number; hours: Hour[] }>({
      query: ({ id, hours }) => ({ url: `/elements/${id}/hours`, method: 'PUT', body: { hours } }),
    }),
    saveAttestation: build.mutation<
      unknown,
      { id: number; forms: { semester: number; kind: string; raw?: string }[] }
    >({
      query: ({ id, forms }) => ({ url: `/elements/${id}/attestation`, method: 'PUT', body: { forms } }),
    }),

    getDictionaries: build.query<{ types: DictType[]; subtypes: DictSubtype[] }, void>({
      query: () => '/dictionaries',
      providesTags: ['Dict'],
    }),
    createType: build.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: '/dictionaries/types', method: 'POST', body }),
      invalidatesTags: ['Dict'],
    }),
    updateType: build.mutation<unknown, { id: number; patch: Record<string, unknown> }>({
      query: ({ id, patch }) => ({ url: `/dictionaries/types/${id}`, method: 'PATCH', body: patch }),
      invalidatesTags: ['Dict'],
    }),
    deleteType: build.mutation<unknown, number>({
      query: (id) => ({ url: `/dictionaries/types/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Dict'],
    }),
    createSubtype: build.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: '/dictionaries/subtypes', method: 'POST', body }),
      invalidatesTags: ['Dict'],
    }),
    updateSubtype: build.mutation<unknown, { id: number; patch: Record<string, unknown> }>({
      query: ({ id, patch }) => ({ url: `/dictionaries/subtypes/${id}`, method: 'PATCH', body: patch }),
      invalidatesTags: ['Dict'],
    }),
    deleteSubtype: build.mutation<unknown, number>({
      query: (id) => ({ url: `/dictionaries/subtypes/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Dict'],
    }),

    getUsers: build.query<User[], void>({
      query: () => '/users',
      providesTags: ['Users'],
    }),
    createUser: build.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      invalidatesTags: ['Users'],
    }),
    updateUser: build.mutation<unknown, { id: number; patch: Record<string, unknown> }>({
      query: ({ id, patch }) => ({ url: `/users/${id}`, method: 'PATCH', body: patch }),
      invalidatesTags: ['Users'],
    }),
  }),
});

export const {
  useLoginMutation,
  useGetPlansQuery,
  useGetPlanQuery,
  useCreatePlanMutation,
  useUpdatePlanMutation,
  useDeletePlanMutation,
  useCopyPlanMutation,
  useGetHistoryQuery,
  useCreateElementMutation,
  useUpdateElementMutation,
  useDeleteElementMutation,
  useSaveHoursMutation,
  useSaveAttestationMutation,
  useGetDictionariesQuery,
  useCreateTypeMutation,
  useUpdateTypeMutation,
  useDeleteTypeMutation,
  useCreateSubtypeMutation,
  useUpdateSubtypeMutation,
  useDeleteSubtypeMutation,
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
} = api;
