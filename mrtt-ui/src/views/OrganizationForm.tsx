'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import ButtonSubmit from '@/components/ButtonSubmit'
import CheckboxWithLabel from '@/components/form/CheckboxWithLabel'
import { FormInput, FormRadioGroup } from '@/components/form/FormInput'
import { FormLayout, formQuestionLabelClassName, FormQuestionDiv } from '@/components/form/layout'
import ItemDoesntExist from '@/components/ItemDoesntExist'
import LoadingIndicator from '@/components/LoadingIndicator'
import SubmitErrorWithExtraErrorContent from '@/components/SubmitErrorWithExtraErrorContent'
import { Button } from '@/components/ui/button'
import { MultiCombobox } from '@/components/ui/combobox'
import { FileDropzone } from '@/components/ui/file-dropzone'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from '@/components/ui/form'
import { ButtonContainer, ContentWrapper, RowFlexEnd } from '@/components/ui/layout'
import { toast } from '@/components/ui/toast'
import { ErrorText, PageTitle } from '@/components/ui/typography'
import USER_ROLES from '@/constants/userRoles'
import { isNotFound, useLoadErrorToast } from '@/hooks/useLoadErrorToast'
import language from '@/language'
import { isApiError } from '@/lib/api'
import {
  countryQueries,
  organizationQueries,
  regionQueries,
  useCreateOrganization,
  useUpdateOrganization
} from '@/queries/organizations'
import type { GmaMembership, Organization } from '@/types/api'

const pageLanguage = language.pages.organizationForm
const {
  adminAcknowledgementRequired,
  countriesRequired,
  logoSize,
  logoType,
  nameRequired,
  regionsRequired
} = pageLanguage.validation

const GMA_MEMBERSHIPS = ['member', 'national_chapter', 'none'] as const satisfies GmaMembership[]
const gmaMembershipOptions = GMA_MEMBERSHIPS.map((value) => ({
  value,
  label: pageLanguage.gmaMembershipOptions[value]
}))

// The formats and size the API accepts for a logo.
const LOGO_TYPES = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/svg+xml': ['.svg']
}
const LOGO_MAX_BYTES = 2 * 1024 * 1024

// The API asks the creator to agree to be listed as admin, so only a new organization asks.
const makeValidationSchema = (isNewOrganization: boolean) =>
  z.object({
    organization_name: z.string({ error: nameRequired }).min(1, nameRequired),
    // Regions only narrow the countries on offer; the API stores the countries and works the
    // regions out from them.
    regions: z.array(z.string()).min(1, regionsRequired),
    // The API requires at least one country (`location_id`s from /countries).
    country_location_ids: z.array(z.string()).min(1, countriesRequired),
    gma_membership: z.enum(GMA_MEMBERSHIPS),
    gma_chapter_name: z.string().optional(),
    logo: z
      .instanceof(File)
      .refine((file) => file.type in LOGO_TYPES, logoType)
      .refine((file) => file.size <= LOGO_MAX_BYTES, logoSize)
      .optional(),
    removeLogo: z.boolean().optional(),
    admin_name_acknowledged: isNewOrganization
      ? z.boolean().refine(Boolean, adminAcknowledgementRequired)
      : z.boolean().optional()
  })

type OrganizationFormValues = z.infer<ReturnType<typeof makeValidationSchema>>

const defaultValues: OrganizationFormValues = {
  organization_name: '',
  regions: [],
  country_location_ids: [],
  gma_membership: 'none',
  gma_chapter_name: '',
  admin_name_acknowledged: false
}

const formValuesFrom = ({
  organization_name,
  regions = [],
  countries = [],
  gma_membership = 'none',
  gma_chapter_name
}: Organization): OrganizationFormValues => ({
  ...defaultValues,
  organization_name,
  regions,
  country_location_ids: countries.map(({ location_id }) => location_id),
  gma_membership,
  gma_chapter_name: gma_chapter_name ?? ''
})

// A picked file, as a URL the preview can show. Revoked when the file changes or goes.
const useFileUrl = (file: File | undefined) => {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : undefined), [file])
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url])
  return url
}

type OrganizationErrorBody = { error?: string; errors?: Record<string, string[]> }

/** The API's reason: `{ error }`, or Rails validation `{ errors: { field: [messages] } }`. */
const apiErrorMessage = (error: unknown) => {
  if (!isApiError<OrganizationErrorBody>(error)) return undefined
  const { error: message, errors } = error.body ?? {}
  if (message) return message
  if (!errors) return undefined
  return Object.entries(errors)
    .map(([field, messages]) => `${field.replaceAll('_', ' ')} ${messages.join(', ')}`)
    .join('. ')
}

/**
 * Creates an organization (`/organizations/new`) or edits one (`/organizations/:id/edit`).
 * Only the organization's admins can edit it.
 */
function OrganizationForm() {
  const [isSubmitError, setIsSubmitError] = useState(false)
  const { organizationId } = useParams<{ organizationId?: string }>()
  const isNewOrganization = !organizationId
  const router = useRouter()

  const organizationQuery = useQuery({
    ...organizationQueries.detail(organizationId ?? ''),
    enabled: !isNewOrganization
  })
  // The organization's details don't say whether the user is its admin; the list does.
  const organizationsQuery = useQuery({
    ...organizationQueries.list(),
    enabled: !isNewOrganization
  })
  const countriesQuery = useQuery(countryQueries.list())
  const regionsQuery = useQuery(regionQueries.list())
  const createOrganization = useCreateOrganization()
  const updateOrganization = useUpdateOrganization(organizationId ?? '')
  const isSubmitting = createOrganization.isPending || updateOrganization.isPending
  useLoadErrorToast(
    organizationQuery.error,
    organizationsQuery.error,
    countriesQuery.error,
    regionsQuery.error
  )
  const isAdmin = organizationsQuery.data?.some(
    ({ id, role }) => String(id) === organizationId && role === USER_ROLES.orgAdmin
  )

  const validationSchema = useMemo(
    () => makeValidationSchema(isNewOrganization),
    [isNewOrganization]
  )
  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(validationSchema, undefined, { raw: true }),
    defaultValues
  })
  const { control, reset, setValue, getValues } = form
  const [regions, countryIds, gmaMembership, logo, removeLogo] = useWatch({
    control,
    name: ['regions', 'country_location_ids', 'gma_membership', 'logo', 'removeLogo']
  })

  useEffect(() => {
    if (organizationQuery.data) reset(formValuesFrom(organizationQuery.data))
  }, [organizationQuery.data, reset])

  const regionOptions = useMemo(
    () => (regionsQuery.data ?? []).map((region) => ({ value: region, label: region })),
    [regionsQuery.data]
  )
  const countries = countriesQuery.data
  // Countries in the picked regions. Ones already picked stay, so none is dropped unseen.
  const countryOptions = useMemo(
    () =>
      (countries ?? [])
        .filter(
          ({ location_id, region }) =>
            (region && regions.includes(region)) || countryIds.includes(location_id)
        )
        .map(({ location_id, name }) => ({ value: location_id, label: name })),
    [countries, regions, countryIds]
  )

  // Removing a region removes the countries picked in it.
  const changeRegions = (nextRegions: string[]) => {
    setValue('regions', nextRegions, { shouldValidate: form.formState.isSubmitted })
    const regionByCountry = new Map(
      (countries ?? []).map(({ location_id, region }) => [location_id, region])
    )
    setValue(
      'country_location_ids',
      getValues('country_location_ids').filter((id) => {
        const region = regionByCountry.get(id)
        return region && nextRegions.includes(region)
      })
    )
  }

  const pickedLogoUrl = useFileUrl(logo)
  const logoError = form.getFieldState('logo', form.formState).error
  const savedLogoUrl = removeLogo ? null : organizationQuery.data?.logo_url
  const logoPreviewUrl = logo ? (logoError ? undefined : pickedLogoUrl) : savedLogoUrl

  const pickLogo = (file: File) => {
    setValue('logo', file, { shouldValidate: true })
    setValue('removeLogo', false)
  }

  // Takes effect on submit, like the rest of the form.
  const clearLogo = () => {
    setValue('logo', undefined, { shouldValidate: true })
    setValue('removeLogo', Boolean(organizationQuery.data?.logo_url))
  }

  const onSuccess = ({ organization_name }: Organization) => {
    const getSuccessMessage = isNewOrganization
      ? language.success.getCreateThingSuccessMessage
      : language.success.getEditThingSuccessMessage
    toast.success(getSuccessMessage(organization_name))
    router.push('/organizations')
  }
  const onError = (error: unknown) => {
    setIsSubmitError(true)
    toast.error(<SubmitErrorWithExtraErrorContent extraErrorContent={apiErrorMessage(error)} />)
  }

  const handleSubmit = ({
    organization_name,
    country_location_ids,
    gma_membership,
    gma_chapter_name,
    logo: logoFile,
    removeLogo: isRemovingLogo,
    admin_name_acknowledged
  }: OrganizationFormValues) => {
    setIsSubmitError(false)
    const organization = {
      organization_name,
      country_location_ids,
      gma_membership,
      // The API keeps a chapter name only for national chapters.
      ...(gma_membership === 'national_chapter'
        ? { gma_chapter_name: gma_chapter_name?.trim() ?? '' }
        : {})
    }
    if (isNewOrganization) {
      createOrganization.mutate(
        {
          ...organization,
          admin_name_acknowledged: Boolean(admin_name_acknowledged),
          logo: logoFile
        },
        { onSuccess, onError }
      )
    } else {
      updateOrganization.mutate(
        { ...organization, logo: logoFile, removeLogo: isRemovingLogo },
        { onSuccess, onError }
      )
    }
  }

  if (organizationQuery.isLoading || organizationsQuery.isLoading) return <LoadingIndicator />
  if (isNotFound(organizationQuery.error)) {
    return <ItemDoesntExist item={pageLanguage.organization} />
  }
  if (!isNewOrganization && !isAdmin) {
    return (
      <ContentWrapper>
        <PageTitle>{pageLanguage.titleEdit}</PageTitle>
        <p>{pageLanguage.notAllowed}</p>
      </ContentWrapper>
    )
  }

  return (
    <ContentWrapper>
      <PageTitle>{isNewOrganization ? pageLanguage.titleNew : pageLanguage.titleEdit}</PageTitle>
      <Form {...form}>
        <FormLayout onSubmit={form.handleSubmit(handleSubmit)} noValidate>
          <FormQuestionDiv>
            <FormInput<OrganizationFormValues, 'organization_name'>
              name='organization_name'
              label={pageLanguage.labelName}
              labelClassName={formQuestionLabelClassName}
              required
            />
          </FormQuestionDiv>
          <FormQuestionDiv className='gap-3.5'>
            <FormField
              control={control}
              name='regions'
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={formQuestionLabelClassName} required>
                    {pageLanguage.labelRegions}
                  </FormLabel>
                  <FormControl>
                    <MultiCombobox
                      options={regionOptions}
                      placeholder={pageLanguage.placeholderRegions}
                      inputRef={field.ref}
                      value={field.value}
                      onChange={changeRegions}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={control}
              name='country_location_ids'
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{pageLanguage.labelCountries}</FormLabel>
                  <FormControl>
                    <MultiCombobox
                      options={countryOptions}
                      placeholder={pageLanguage.placeholderCountries}
                      inputRef={field.ref}
                      value={field.value}
                      onChange={field.onChange}
                      disabled={!regions.length}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormQuestionDiv>
          <FormQuestionDiv className='gap-3.5'>
            <FormRadioGroup<OrganizationFormValues, 'gma_membership'>
              name='gma_membership'
              label={pageLanguage.labelGmaMembership}
              labelClassName={formQuestionLabelClassName}
              options={gmaMembershipOptions}
              required
            />
            {gmaMembership === 'national_chapter' ? (
              <FormInput<OrganizationFormValues, 'gma_chapter_name'>
                name='gma_chapter_name'
                label={pageLanguage.labelChapterName}
              />
            ) : null}
          </FormQuestionDiv>
          <FormQuestionDiv>
            <FormField
              control={control}
              name='logo'
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={formQuestionLabelClassName}>
                    {pageLanguage.labelLogo}
                  </FormLabel>
                  {logoPreviewUrl ? (
                    <div className='flex items-center gap-4'>
                      <img
                        src={logoPreviewUrl}
                        alt={pageLanguage.logoPreview}
                        className='max-h-24 max-w-48 object-contain'
                      />
                      <Button type='button' variant='outline' onClick={clearLogo}>
                        {pageLanguage.removeLogo}
                      </Button>
                    </div>
                  ) : null}
                  <FormControl>
                    <FileDropzone
                      instructions={pageLanguage.logoInstructions}
                      accept={LOGO_TYPES}
                      fileName={field.value?.name}
                      // A wrong file is kept too, so the schema can say what is wrong with it.
                      onDrop={([accepted], [rejection]) => {
                        const file = accepted ?? rejection?.file
                        if (file) pickLogo(file)
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormQuestionDiv>
          {isNewOrganization ? (
            <FormQuestionDiv>
              <FormField
                control={control}
                name='admin_name_acknowledged'
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <CheckboxWithLabel
                        label={pageLanguage.labelAdminAcknowledgement}
                        inputRef={field.ref}
                        checked={Boolean(field.value)}
                        onCheckedChange={field.onChange}
                        required
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </FormQuestionDiv>
          ) : null}
          <RowFlexEnd>
            {isSubmitError ? <ErrorText>{language.error.submit}</ErrorText> : null}
          </RowFlexEnd>
          <ButtonContainer className='pt-4'>
            <Button type='button' variant='outline' onClick={() => router.push('/organizations')}>
              {language.buttons.cancel}
            </Button>
            <ButtonSubmit isSubmitting={isSubmitting} />
          </ButtonContainer>
        </FormLayout>
      </Form>
    </ContentWrapper>
  )
}

export default OrganizationForm
