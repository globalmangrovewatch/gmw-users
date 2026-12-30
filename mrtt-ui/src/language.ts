type UserAndOrganization = { userName: string; organizationName: string }

const error = {
  apiLoad: 'Loading data from the api failed. Please try again.',
  delete: 'Deleting that item failed. Please try again.',
  getItemDoesntExistMessage: (item: string) => `That ${item} doesnt exist.`,
  generic: 'Something went wrong. Please try again.',
  submit: 'Saving failed. Please try again.'
} as const

const success = {
  getCreateThingSuccessMessage: (thing: string) => `${thing}, has been created.`,
  getDeleteThingSuccessMessage: (thing: string) => `${thing} has been deleted.`,
  getEditThingSuccessMessage: (thing: string) => `${thing} has been edited.`,
  signup: 'Please check your email for verification instructions.',
  submit: 'The data has been saved.'
} as const
const form = {
  checkboxGroupOtherInputPlaceholder: 'If other, please state.',
  checkboxGroupOtherLabel: 'Other',
  error: {
    yearTooLow: 'Year must be greater than 1900',
    noYearProvided: 'You must specify a year',
    yearTooHigh: 'Year must less than or equal to the current year',
    notANumber: 'Please enter a number',
    wholeNumber: 'Please enter a whole number',
    notNegative: 'Please enter 0 or more',
    percentage: 'Please enter a percentage between 0 and 100'
  },
  navigateBackToSiteOverview: 'Return to site form overview',
  required: 'This is a required field',
  requiredIndicator: 'Indicates required field',
  selectLabel: 'Select',
  tabularDeletePrompt: {
    title: 'Delete Row: ',
    promptText: 'Are you sure you want to delete this row?',
    buttonText: 'Yes, delete this row'
  },
  validationAlert: {
    title: 'The form was not saved',
    description: 'Please check the form below for validation errors'
  },
  deleteForm: 'Delete Form',
  deletePrompt: {
    title: 'Delete Form: ',
    promptText: 'Are you sure you want to delete this form?',
    buttonText: 'Yes, delete this form'
  },
  dateUtc: 'Dates are UTC',
  datePickerTitle: 'Date',
  datePickerEmpty: 'Select date'
} as const

const multiselectWithOtherFormQuestion = {
  validation: {
    selectAtLeastOneItem: 'Please select at least one item.',
    clarifyOther: 'Please clarify other item.'
  }
} as const

const pages = {
  pageNotFound: { title: 'Page Not Found' },
  login: {
    title: 'Log in',
    email: 'Email',
    password: 'Password',
    signUp: 'Sign Up',
    forgotPassword: 'Forgot your password?'
  },
  socioeconomicGovernanceStatusOutcomes: {
    missingSocioeconomicAims: 'Please select aims from question 3.2 in the Restoration Aims form'
  },
  costs: {
    missingInterventionsWarning:
      'Please select interventions from question 6.2a and 6.4 in the Site Interventions form'
  },
  restorationAims: {
    missingStakeholdersWarning:
      'In order to rank the importance of aims, questions 2.1 will need to be filled out in the Site Background form.'
  },
  userSignUp: {
    confirmPassword: 'Re-type password',
    email: 'Email',
    name: 'Name',
    password: 'Password',
    title: 'Sign Up',
    validation: {
      emailValid: 'Must be a valid email',
      passwordMinimumCharacters: 'Password must be at the minimum 8 characters long',
      passwordsMustMatch: 'Passwords must match',
      termsAndConditions: 'You must accept the terms and conditions to sign up'
    }
  },
  resetPassword: {
    confirmPassword: 'Re-type new password',
    password: 'New password',
    success: 'Your password has been reset. Please use it to log in.',
    title: 'Reset Password',
    validation: {
      passwordMinimumCharacters: 'Password must be at the minimum 8 characters long',
      passwordsMustMatch: 'Passwords must match'
    }
  },
  forgotPassword: {
    title: 'Forgot Password',
    email: 'Email',
    success:
      'Your request has been submitted. If you have an account with that email address, you will receive an email with further instructions.'
  },
  organizations: {
    allData: 'All Data',
    downloadOrganizationSites: 'Download Data',
    filterCountry: 'Region',
    joinRequested: 'Join requested.',
    joinRequestedDetails:
      'Admins can approve or reject join requests. No contact information is shared.',
    joinRequestedLabel: (name: string) => `Join requested for ${name}`,
    manageUsers: 'Manage users',
    moreAdmins: (count: number) => `${count} more`,
    newOrganizationButton: 'New Org',
    noAdmins: 'No admins listed',
    noOtherOrganizations: 'There are no other organizations',
    noMatches: 'No organizations match your search',
    noYourOrganizations: 'You dont have any organizations',
    publicData: 'Public Data',
    requestToJoin: (name: string) => `Request to join ${name}`,
    searchPlaceholder: 'Search organizations',
    title: 'Organizations',
    titleOtherOrganizations: 'Other Organizations',
    titleSuggestedOrganizations: 'Suggested Organizations',
    titleYourOrganizations: 'Your Organizations'
  },
  organizationForm: {
    gmaMembershipOptions: {
      member: 'GMA member',
      national_chapter: 'Part of a GMA national chapter',
      none: 'None'
    },
    labelAdminAcknowledgement:
      'I agree that my name is shown publicly as an admin of this organization',
    labelChapterName: 'National chapter name',
    labelCountries: 'Countries',
    labelGmaMembership: 'GMA membership',
    labelLogo: 'Organization logo',
    labelName: 'Organization name',
    labelRegions: 'Region',
    logoInstructions:
      'Click or drag and drop a file here. Accepted formats are .png, .jpeg, .webp and .svg',
    logoPreview: 'Organization logo',
    notAllowed: 'Only the admins of this organization can edit it.',
    organization: 'organization',
    placeholderCountries: 'Country',
    placeholderRegions: 'Region',
    removeLogo: 'Remove logo',
    titleEdit: 'Edit Organization',
    titleNew: 'New Organization',
    validation: {
      adminAcknowledgementRequired: 'Please agree to be shown as the organization’s admin',
      nameRequired: 'Please enter a name',
      countriesRequired: 'Please select at least one country',
      regionsRequired: 'Please select at least one region',
      logoType: 'The logo must be a .png, .jpeg, .webp or .svg file',
      logoSize: 'The logo must be 2 MB or smaller'
    }
  },
  sites: {
    allData: 'All Data',
    downloadSites: 'Download Data',
    lastUpdated: 'Last updated',
    newSiteButton: 'New Site',
    noSites: 'There are no sites yet.',
    noTrainingSites:
      'There are no training sites yet. Sites you create in the training environment will appear here.',
    publicData: 'Public Data',
    title: 'Sites'
  },
  landscapeForm: {
    delete: 'Delete this landscape',
    deletePrompt: {
      title: 'Delete Landscape',
      promptText: 'Are you sure you want to delete this landscape?',
      buttonText: 'Yes, delete this landscape'
    },
    isAssociatedSites:
      'You must change the associated sites to another landscape before you can delete this landscape.',
    labelName: 'Name',
    labelOrganizations: 'Organizations',
    landscape: 'landscape',
    noAssociatedSites: 'This landscape has no associated sites.',
    titleEdit: 'Edit Landscape',
    titleNew: 'New Landscape',
    validation: {
      nameRequired: 'Please enter a name.',
      organizationRequired: 'Please choose at least one organization.'
    }
  },
  landscapes: {
    newLandscapeButton: 'New Landscape',
    noOrganizations: 'No organizations in this landscape',
    noSites: 'No sites in this landscape',
    organizations: 'Organizations',
    sites: 'Sites',
    title: 'Landscapes'
  },
  siteform: {
    defaultSectionPrivacyDescription:
      "Default Data Privacy determines if the data from each form will be sharable or not. Each form's privacy can be edited individually later. An exception is that Site Details and Location form is always set to public regardless of the default selected here.",
    titleEditSite: 'Site Settings',
    titleNewSite: 'Create a site',
    labelName: 'Site Name',
    labelLandscape: 'Landscape',
    labelDefaultSectionPrivacy: 'Default Data Privacy',
    site: 'site',
    validation: {
      nameRequired: 'Please enter a name',
      landscapeRequired: 'Please select a landscape'
    }
  },
  manageOrganizationUsers: {
    delete: 'Delete this user',
    deletePrompt: {
      title: 'Delete Organization User',
      getPromptText: ({ userName, organizationName }: UserAndOrganization) =>
        `Are you sure you want to delete ${userName} from ${organizationName}?`,
      buttonText: 'Yes, delete this user'
    },
    newUser: 'New User',
    title: 'Users',
    usersTable: {
      name: 'Name',
      email: 'Email',
      admin: 'Admin',
      user: 'User',
      remove: 'Remove from Organization'
    }
  },
  newOrganizationUser: {
    backToUsers: 'Back to users',
    description: 'Only users that have signed up can be added to organizations.',
    email: "New user's email address",
    getTitle: (organization: string) => `New User for ${organization}`,
    getUserAdded: ({ userName, organizationName }: UserAndOrganization) =>
      `The user, ${userName}, has been added to ${organizationName}`,
    getUserDoesntExist: (userName: string) => `The user, ${userName}, is not registered.`,
    orgAdmin: 'Admin',
    orgUser: 'User',
    role: 'Role'
  },
  siteQuestionsOverview: {
    downloadSiteData: 'Download Report',
    settings: 'Settings',
    getSiteTitle: (siteName: string, siteId: string) => `${siteName} - ${siteId}`,

    formGroupTitle: {
      intervention: 'Intervention',
      monitoring: 'Monitoring',
      registration: 'Registration'
    },
    formName: {
      siteDetails: 'Site Details and Location',
      siteBackground: 'Site Background',
      restorationAims: 'Restoration Aims',
      causesOfDecline: 'Causes of Decline',
      preRestorationAssessment: 'Pre-Restoration Assessment',
      siteInterventions: 'Site Interventions',
      costs: 'Costs',
      managementStatusAndEffectiveness: 'Management Status and Effectiveness',
      socioeconomicGovernanceStatusOutcomes: 'Socioeconomic and Governance Status and Outcomes',
      ecologicalStatusOutcomes: 'Ecological Status and Outcomes'
    },
    addMonitoringSectionButton: 'Add Monitoring Section',
    noMonitoringSections: "You don't have any monitoring sections for this site yet.",
    deleteSite: 'Delete Site',
    deleteSitePrompt: {
      title: 'Delete Site?',
      getPromptText: (siteName: string, siteId: string) =>
        `Are you sure you want to delete the site ${siteName} with the ID ${siteId}?`,
      buttonText: 'Delete Site'
    },
    clearResponses: 'Clear All Responses',
    clearResponsesPrompt: {
      title: 'Clear All Responses?',
      getPromptText: (siteName: string) =>
        `Are you sure you want to clear all responses for the site ${siteName}? This removes every answer, including the monitoring forms and the site area, and can't be undone.`,
      buttonText: 'Clear All Responses',
      getSuccessMessage: (siteName: string) => `All responses for ${siteName} have been cleared.`,
      error: 'Clearing the responses failed. Please try again.'
    }
  }
} as const

const buttons = {
  cancel: 'Cancel',
  ok: 'OK',
  deleting: 'Deleting...',
  clearing: 'Clearing...',
  edit: 'Edit',
  save: 'Save',
  saving: 'Saving...',
  submit: 'Submit',
  submitting: 'Submitting...'
} as const

const maybePluralize = (count: number, noun: string, suffix = 's') =>
  `${count} ${noun}${count !== 1 ? suffix : ''}`

const projectAreaMap = {
  dropzoneText:
    'Click or drag and drop a file here. Accepted formats are geojson, KML and shapefile. Shapefiles must be provided as a .zip file containing the minimum set of shapefile files (.shp, .shx and .dbf).',
  siteArea: 'Site Area',
  controls: {
    drawPolygon: 'Draw a new polygon',
    editArea: 'Edit site area',
    deleteArea: 'Delete site area',
    locate: 'Go to my location',
    locating: 'Finding your location…',
    enterFullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    basemap: 'Basemap',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    planetMonth: 'Month',
    planetUnavailable: 'Planet imagery could not be loaded.',
    layers: 'Layers',
    mangroveExtent: 'Mangrove extent (10m)'
  },
  basemaps: {
    satellite: 'Satellite',
    light: 'Light',
    'planet-visual': 'Planet monthly (visual)',
    'planet-analytic': 'Planet monthly (analytic)'
  },
  locationErrors: {
    denied: 'Location access is blocked. Allow it in your browser settings to go to your location.',
    timeout: 'Your location could not be found in time. Try again.',
    unavailable: 'Your location could not be found.',
    unsupported: 'This browser cannot find your location.'
  },
  yourLocation: 'Your location',
  offlineMapNote:
    'You are offline. The map shows only the areas viewed online on this device in the last 30 days. You can still draw the site area.',
  siteAreaInstructions:
    'Draw the site area on the map or upload from file. Uploaded geometry can be edited. Only polygon geometry from uploaded files will be included. Lines and points will be ignored. ',
  uploadErrorPrefix:
    'Please check that your uploaded file contains valid geometry. An error occured uploading site area',
  getLineAndPointCounts: (lineCount: number, pointCount: number) => {
    const fileContains = 'Uploaded file contains'
    const notIncluded = 'which will not be included in the site area'

    if (lineCount && pointCount) {
      return `${fileContains} ${maybePluralize(lineCount, 'line')} and ${maybePluralize(
        pointCount,
        'point'
      )} ${notIncluded}.`
    }

    if (lineCount) {
      return `${fileContains} ${maybePluralize(lineCount, 'line')} ${notIncluded}.`
    }

    if (pointCount) {
      return `${fileContains} ${maybePluralize(pointCount, 'point')} ${notIncluded}.`
    }
  }
} as const

const header = {
  logout: 'Logout',
  unsyncedLogoutPrompt: {
    title: 'Log out with changes not synced?',
    description:
      'Some changes saved on this device have not synced yet. Logging out deletes them from this device.',
    confirm: 'Log out and delete them'
  }
} as const

const unsavedChanges = {
  title: 'Save changes?',
  description: 'You have unsaved changes in this section.',
  discard: 'Discard',
  saveError: 'Saving this section failed. Please try again.'
} as const

const questionNav = {
  allMandatoryAnswered: 'All mandatory questions of the site are answered.',
  completeIntervention: 'Complete Intervention',
  hideOptionalQuestions: 'Hide non-mandatory questions',
  getMandatoryQuestionsLeft: (count: number) =>
    `${count} mandatory ${count === 1 ? 'question is' : 'questions are'} left to complete the site. The next one is in`,
  noMandatoryQuestions: 'This section has no mandatory questions.',
  nextSection: 'Next',
  previousSection: 'Previous',
  sectionSelect: 'Go to section',
  privacySaveError: "Saving this section's privacy failed. Please try again.",
  privacySavingSuccess: success.getEditThingSuccessMessage("This section's privacy"),
  privacySelectUndefined: 'Select Privacy',
  returnToSite: 'Return to Site Form Overview'
} as const

const progressTracker = {
  label: 'Progress Tracker:',
  infoLabel: 'How progress is counted',
  info: [
    'Progress counts only the mandatory questions, marked with *, of the site registration sections. Optional questions and monitoring forms do not change it.',
    'It is updated when a section is saved.'
  ]
} as const

const sectionPrivacy = {
  private: 'Private',
  public: 'Public'
} as const

const sidebar = {
  trainingEnvironment: 'Training env.',
  trainingUnavailableOffline: 'Unavailable offline',
  trainingUnavailableUnsynced: 'Sync or discard your changes first'
} as const

const trainingEnvironment = {
  title: 'Training environment',
  description:
    'You are in the training environment. Sites, landscapes and organizations created here are for practice and do not affect real data. Turn it off from the sidebar.',
  dialog: {
    purposeTitle: 'Purpose of the sandbox environment',
    purpose: [
      'Welcome to the Mangrove Restoration Tracker Tool (MRTT) Training Environment—a sandbox space designed to help you master the MRTT data entry workflow before submitting live project records to the global database.',
      'Here, you can freely explore the MRTT portal’s structure and practice how to log pre-restoration baselines, active restoration interventions, and long-term post-restoration monitoring data without affecting real-world datasets. You can test different types of data inputs, experiment with spatial boundary uploads, and familiarize yourself with required fields and validation rules at your own pace.'
    ],
    noteLabel: 'Note:',
    note: 'Because this is a dedicated practice environment, all entries created here are for training purposes only and will not appear on the public Global Mangrove Watch platform. Once you are confident with the workflow, switch over to the live MRTT portal to officially register and track your restoration projects.',
    documentationTitle: 'Relevant documentation',
    userGuidesTitle: 'MRTT user guides',
    userGuides:
      'give step-by-step instructions for entering data, describe the question types and give an overview of each question.',
    userGuideButton: 'User guide',
    aboutTitle: 'About the MRTT',
    about: 'explains what the tool is for and what it records across a restoration project.',
    aboutButton: 'Learn more',
    back: 'Back',
    leaveWarningTitle: 'Leaving the training environment',
    leaveWarning:
      'Training sites are never added to the live MRTT. A site you’re still working on will be added to the live MRTT once you complete it.',
    access: 'Access the training environment',
    leave: 'Leave the training environment'
  }
} as const

export default {
  buttons,
  error,
  form,
  header,
  multiselectWithOtherFormQuestion,
  pages,
  progressTracker,
  projectAreaMap,
  questionNav,
  sectionPrivacy,
  sidebar,
  success,
  trainingEnvironment,
  unsavedChanges
}
