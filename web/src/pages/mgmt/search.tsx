import NonEssentialQuestions from "@businessnjgovnavigator/content/roadmaps/nonEssentialQuestions.json";
import Steps from "@businessnjgovnavigator/content/roadmaps/steps.json";
import DomesticEmployerSteps from "@businessnjgovnavigator/content/roadmaps/steps-domestic-employer.json";
import ForeignSteps from "@businessnjgovnavigator/content/roadmaps/steps-foreign.json";
import { getIndustries, type Industry } from "@businessnjgovnavigator/shared/industry";
import {
  searchAnytimeActionLicenseReinstatements,
  searchCategories,
  searchCovids,
  searchFaqs,
  searchPages,
  searchRecents,
  searchTropicalStormIda,
} from "@businessnjgovnavigator/shared/lib/search";
import { searchAnytimeActionTasks } from "@businessnjgovnavigator/shared/lib/search/searchAnytimeActionTasks";
import { searchBusinessFormation } from "@businessnjgovnavigator/shared/lib/search/searchBusinessFormation";
import { searchCertifications } from "@businessnjgovnavigator/shared/lib/search/searchCertifications";
import { searchConfig } from "@businessnjgovnavigator/shared/lib/search/searchConfig";
import { searchContextualInfo } from "@businessnjgovnavigator/shared/lib/search/searchContextualInfo";
import { searchFundings } from "@businessnjgovnavigator/shared/lib/search/searchFundings";
import { searchIndustries } from "@businessnjgovnavigator/shared/lib/search/searchIndustries";
import { searchLicenseEvents } from "@businessnjgovnavigator/shared/lib/search/searchLicenseEvents";
import { searchNonEssentialQuestions } from "@businessnjgovnavigator/shared/lib/search/searchNonEssentialQuestions";
import { searchXrayRenewalCalendarEvent } from "@businessnjgovnavigator/shared/lib/search/searchRenewalCalendarEvents";
import { searchSidebarCards } from "@businessnjgovnavigator/shared/lib/search/searchSidebarCards";
import { searchSteps } from "@businessnjgovnavigator/shared/lib/search/searchSteps";
import { searchTasks } from "@businessnjgovnavigator/shared/lib/search/searchTasks";
import { searchTaxFilings } from "@businessnjgovnavigator/shared/lib/search/searchTaxFilings";
import { searchWebflowLicenses } from "@businessnjgovnavigator/shared/lib/search/searchWebflowLicenses";
import type {
  GroupedConfigMatch,
  Match,
} from "@businessnjgovnavigator/shared/lib/search/typesForSearch";
import {
  loadAllAddOns,
  loadAllAnytimeActionLicenseReinstatements,
  loadAllAnytimeActionTasks,
  loadAllArchivedCertifications,
  loadAllArchivedContextualInfo,
  loadAllCategories,
  loadAllCertifications,
  loadAllContextualInfo,
  loadAllCovids,
  loadAllEnvironmentTasks,
  loadAllFaqs,
  loadAllFilings,
  loadAllFundings,
  loadAllLicenseCalendarEvents,
  loadAllLicenseTasks,
  loadAllMunicipalTasks,
  loadAllPageMetadata,
  loadAllPages,
  loadAllRaffleBingoSteps,
  loadAllRecents,
  loadAllTasksOnly,
  loadAllTropicalStormIda,
  loadAllWebflowLicenses,
  loadCmsConfig,
  loadFormationDbaContent,
  loadRoadmapSideBarDisplayContent,
  loadXrayRenewalCalendarEvent,
} from "@businessnjgovnavigator/shared/static";
import type {
  AnytimeActionLicenseReinstatement,
  AnytimeActionTask,
  CategoryItem,
  Certification,
  CmsConfig,
  ContextualInfoFile,
  CovidItem,
  FaqItem,
  Filing,
  FormationDbaDisplayContent,
  Funding,
  IndustryRoadmap,
  LicenseEventType,
  NonEssentialQuestion,
  PageItem,
  PageMetadata,
  RecentItem,
  RoadmapDisplayContent,
  SidebarCardContent,
  Step,
  Task,
  TaskWithoutLinks,
  TropicalStormIdaItem,
  WebflowLicense,
  XrayRenewalCalendarEventType,
} from "@businessnjgovnavigator/shared/types";
import { TextField } from "@mui/material";
import type { GetStaticPropsResult } from "next";
import { type ChangeEvent, type KeyboardEvent, type ReactElement, useState } from "react";
import { MgmtAuth } from "@/components/auth/MgmtAuth";
import { SingleColumnContainer } from "@/components/njwds/SingleColumnContainer";
import { Alert } from "@/components/njwds-extended/Alert";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageSeo } from "@/components/Seo";
import { MatchCollection } from "@/components/search/MatchCollection";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import { getNetlifyConfig } from "@/lib/static/admin/getNetlifyConfig";

interface Props {
  netlifyConfig: unknown;
  noAuth: boolean;
  tasks: Task[];
  licenseTasks: Task[];
  municipalTasks: Task[];
  envTasks: Task[];
  raffleBingoSteps: Task[];
  certifications: Certification[];
  archivedCertifications: Certification[];
  fundings: Funding[];
  webflowLicenses: WebflowLicense[];
  filings: Filing[];
  roadmapDisplayContent: RoadmapDisplayContent;
  contextualInfo: ContextualInfoFile[];
  archivedContextualInfo: ContextualInfoFile[];
  licenseCalendarEvents: LicenseEventType[];
  xrayRenewalCalendarEvent: XrayRenewalCalendarEventType;
  anytimeActionTasks: AnytimeActionTask[];
  anytimeActionLicenseReinstatements: AnytimeActionLicenseReinstatement[];
  pageMetaData: PageMetadata[];
  cmsConfig: CmsConfig;
  formationDbaContent: FormationDbaDisplayContent;
  addOns: IndustryRoadmap[];
  industries: Industry[];
  categories: CategoryItem[];
  covids: CovidItem[];
  faqs: FaqItem[];
  pages: PageItem[];
  recents: RecentItem[];
  tropicalStormIda: TropicalStormIdaItem[];
}

interface SearchState {
  term: string;
  error: {
    message: string;
    term: string;
  } | null;
  hasSearched: boolean;
}

const SearchContentPage = (props: Props): ReactElement => {
  const [isAuthed, setIsAuthed] = useState<boolean>(false);
  const [password, setPassword] = useState<string>("");
  const [searchState, setSearchState] = useState<SearchState>({
    term: "",
    error: null,
    hasSearched: false,
  });
  const [businessFormationMatches, setBusinessFormationMatches] = useState<Match[]>([]);
  const [taskMatches, setTaskMatches] = useState<Match[]>([]);
  const [licenseTaskMatches, setLicenseTaskMatches] = useState<Match[]>([]);
  const [municipalTaskMatches, setMunicipalTaskMatches] = useState<Match[]>([]);
  const [raffleBingoStepMatches, setRaffleBingoStepMatches] = useState<Match[]>([]);
  const [envTaskMatches, setEnvTaskMatches] = useState<Match[]>([]);
  const [certMatches, setCertMatches] = useState<Match[]>([]);
  const [certArchiveMatches, setCertArchiveMatches] = useState<Match[]>([]);
  const [fundingMatches, setFundingMatches] = useState<Match[]>([]);
  const [industryMatches, setIndustryMatches] = useState<Match[]>([]);
  const [stepsMatches, setStepsMatches] = useState<Match[]>([]);
  const [nonEssentialQuestionsMatches, setNonEssentialQuestionsMatches] = useState<Match[]>([]);
  const [webflowLicenseMatches, setWebflowLicenseMatches] = useState<Match[]>([]);
  const [filingMatches, setFilingMatches] = useState<Match[]>([]);
  const [anytimeActionTaskMatches, setAnytimeActionTaskMatches] = useState<Match[]>([]);
  const [anytimeActionLicenseReinstatementMatches, setAnytimeActionLicenseReinstatementMatches] =
    useState<Match[]>([]);
  const [sidebarCardMatches, setSidebarCardMatches] = useState<Match[]>([]);
  const [contextualInfoMatches, setContextualInfoMatches] = useState<Match[]>([]);
  const [archivedContextualInfoMatches, setArchivedContextualInfoMatches] = useState<Match[]>([]);
  const [licenseCalendarEventMatches, setLicenseCalendarEventMatches] = useState<Match[]>([]);
  const [xrayRenewalCalendarEventMatches, setXrayRenewalCalendarEventMatches] = useState<Match[]>(
    [],
  );
  const [groupedConfigMatches, setGroupedConfigMatches] = useState<GroupedConfigMatch[]>([]);
  const [categoryMatches, setCategoryMatches] = useState<Match[]>([]);
  const [covidMatches, setCovidMatches] = useState<Match[]>([]);
  const [faqMatches, setFaqMatches] = useState<Match[]>([]);
  const [pageMatches, setPageMatches] = useState<Match[]>([]);
  const [recentMatches, setRecentMatches] = useState<Match[]>([]);
  const [tropicalStormIdaMatches, setTropicalStormIdaMatches] = useState<Match[]>([]);

  const { Config } = useConfig();

  const sidebarCards: SidebarCardContent[] = Object.values(
    props.roadmapDisplayContent.sidebarDisplayContent,
  );

  const updateSearchState = (updates: Partial<SearchState>): void => {
    setSearchState((prev) => ({ ...prev, ...updates }));
  };

  const handleKeyPress = (event: KeyboardEvent<HTMLDivElement>, submit: () => void): void => {
    if (event.code === "Enter") {
      submit();
    }
  };

  const handleSearchInput = (event: ChangeEvent<HTMLInputElement>): void => {
    updateSearchState({ term: event.target.value, hasSearched: false });
  };

  const onSearchSubmit = (): void => {
    updateSearchState({ error: null });

    if (searchState.term === "") return;

    const lowercaseTerm = searchState.term.toLowerCase();

    try {
      setGroupedConfigMatches(searchConfig(Config, { term: lowercaseTerm }, props.cmsConfig));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      updateSearchState({ error: { message, term: searchState.term } });
      console.error(error);
    }
    setTaskMatches(searchTasks(props.tasks, lowercaseTerm, props.industries, props.addOns));
    setLicenseTaskMatches(
      searchTasks(
        props.licenseTasks,
        lowercaseTerm,

        props.industries,
        props.addOns,
      ),
    );
    setMunicipalTaskMatches(
      searchTasks(
        props.municipalTasks,
        lowercaseTerm,

        props.industries,
        props.addOns,
      ),
    );
    setRaffleBingoStepMatches(
      searchTasks(
        props.raffleBingoSteps,
        lowercaseTerm,

        props.industries,
        props.addOns,
      ),
    );
    setEnvTaskMatches(searchTasks(props.envTasks, lowercaseTerm, props.industries, props.addOns));
    setCertMatches(searchCertifications(props.certifications, lowercaseTerm));
    setCertArchiveMatches(searchCertifications(props.archivedCertifications, lowercaseTerm));
    setFundingMatches(searchFundings(props.fundings, lowercaseTerm));
    setIndustryMatches(
      searchIndustries(getIndustries({ overrideShowDisabledIndustries: true }), lowercaseTerm),
    );
    setAnytimeActionTaskMatches(searchAnytimeActionTasks(props.anytimeActionTasks, lowercaseTerm));
    setAnytimeActionLicenseReinstatementMatches(
      searchAnytimeActionLicenseReinstatements(
        props.anytimeActionLicenseReinstatements,
        lowercaseTerm,
      ),
    );

    const defaultStepsMatches = searchSteps(Steps.steps as Step[], lowercaseTerm, {
      filename: "steps",
      displayTitle: "Steps",
    });
    const domesticEmployerStepsMatches = searchSteps(
      DomesticEmployerSteps.steps as Step[],
      lowercaseTerm,
      {
        filename: "steps-domestic-employer",
        displayTitle: "Steps - Domestic Employer",
      },
    );
    const foreignStepsMatches = searchSteps(ForeignSteps.steps as Step[], lowercaseTerm, {
      filename: "steps-foreign",
      displayTitle: "Steps - Dakota",
    });
    setStepsMatches([
      ...defaultStepsMatches,
      ...domesticEmployerStepsMatches,
      ...foreignStepsMatches,
    ]);

    setNonEssentialQuestionsMatches(
      searchNonEssentialQuestions(
        NonEssentialQuestions.nonEssentialQuestionsArray as NonEssentialQuestion[],
        lowercaseTerm,
      ),
    );

    setWebflowLicenseMatches(searchWebflowLicenses(props.webflowLicenses, lowercaseTerm));
    setFilingMatches(searchTaxFilings(props.filings, lowercaseTerm));
    setSidebarCardMatches(searchSidebarCards(sidebarCards, lowercaseTerm));
    setContextualInfoMatches(searchContextualInfo(props.contextualInfo, lowercaseTerm));
    setArchivedContextualInfoMatches(
      searchContextualInfo(props.archivedContextualInfo, lowercaseTerm),
    );
    setLicenseCalendarEventMatches(searchLicenseEvents(props.licenseCalendarEvents, lowercaseTerm));

    setXrayRenewalCalendarEventMatches(
      searchXrayRenewalCalendarEvent(props.xrayRenewalCalendarEvent, lowercaseTerm),
    );

    const businessFormationInfo: TaskWithoutLinks[] = Object.values(
      props.formationDbaContent.formationDbaContent,
    );
    setBusinessFormationMatches(searchBusinessFormation(businessFormationInfo, lowercaseTerm));
    setCategoryMatches(searchCategories(props.categories, lowercaseTerm));
    setCovidMatches(searchCovids(props.covids, lowercaseTerm));
    setFaqMatches(searchFaqs(props.faqs, lowercaseTerm));
    setPageMatches(searchPages(props.pages, lowercaseTerm));
    setRecentMatches(searchRecents(props.recents, lowercaseTerm));
    setTropicalStormIdaMatches(searchTropicalStormIda(props.tropicalStormIda, lowercaseTerm));
    updateSearchState({ hasSearched: true });
  };

  const noMatches = (): boolean => {
    return (
      searchState.hasSearched &&
      [
        ...taskMatches,
        ...licenseTaskMatches,
        ...municipalTaskMatches,
        ...raffleBingoStepMatches,
        ...envTaskMatches,
        ...certMatches,
        ...certArchiveMatches,
        ...fundingMatches,
        ...industryMatches,
        ...stepsMatches,
        ...nonEssentialQuestionsMatches,
        ...filingMatches,
        ...licenseCalendarEventMatches,
        ...xrayRenewalCalendarEventMatches,
        ...sidebarCardMatches,
        ...webflowLicenseMatches,
        ...archivedContextualInfoMatches,
        ...contextualInfoMatches,
        ...groupedConfigMatches,
        ...anytimeActionTaskMatches,
        ...anytimeActionLicenseReinstatementMatches,
        ...businessFormationMatches,
        ...categoryMatches,
        ...covidMatches,
        ...faqMatches,
        ...pageMatches,
        ...recentMatches,
        ...tropicalStormIdaMatches,
      ].length === 0
    );
  };

  const taskCollection = {
    "Tasks - All (option to map to static site)": taskMatches,
    "License Tasks (Navigator with Webflow mappings)": licenseTaskMatches,
    "Tasks - Municipal": municipalTaskMatches,
    "Raffle Bingo Steps": raffleBingoStepMatches,
    "Webflow Licenses": webflowLicenseMatches,
  };

  const envCollection = {
    "Environmental Requirements - Config": envTaskMatches,
  };

  const certCollection = {
    "Cert Opps - Content": certMatches,
    "Cert Opps - Archived": certArchiveMatches,
  };

  const fundingCollection = {
    "Fund Opps - Content": fundingMatches,
  };

  const roadmapsCollection = {
    "Roadmaps - Settings": stepsMatches,
    "Roadmaps - Non Essential Questions": nonEssentialQuestionsMatches,
    "Roadmaps - Industries": industryMatches,
  };

  const calendarCollection = {
    "Taxes Filings - All": filingMatches,
    "Consumer Affairs License Expiration / Renewal Events": licenseCalendarEventMatches,
  };

  const dashboardCollection = {
    "Sidebar Cards Content": sidebarCardMatches,
  };

  const miscCollection = {
    "Contextual Information": contextualInfoMatches,
  };

  const anytimeActionCollection = {
    "Anytime Actions Tasks": anytimeActionTaskMatches,
    "Anytime Action With Consumer Affairs License Integrations (Reinstatements)":
      anytimeActionLicenseReinstatementMatches,
  };

  const renewalCalendarCollection = {
    "Xray Renewal Calendar Event": xrayRenewalCalendarEventMatches,
  };

  const staticSiteContentCollection = {
    Categories: categoryMatches,
    COVIDs: covidMatches,
    FAQs: faqMatches,
    Pages: pageMatches,
    Recents: recentMatches,
    "Tropical Storm Ida": tropicalStormIdaMatches,
  };

  const authedView = (
    <div>
      <h1>Search in CMS</h1>
      <label htmlFor="search">Search Exact Text</label>
      <TextField
        name="search"
        variant="outlined"
        type="text"
        value={searchState.term}
        onChange={handleSearchInput}
        onKeyDown={(event): void => handleKeyPress(event, onSearchSubmit)}
        slotProps={{
          htmlInput: { id: "search" },
        }}
      />
      <button
        type="button"
        onClick={onSearchSubmit}
        className="usa-button margin-top-2 margin-bottom-4"
      >
        Submit
      </button>
      {noMatches() && <div>No matches.</div>}
      {searchState.error && (
        <Alert className="margin-bottom-4" rounded variant="warning">
          <div>
            Some results might be missing for <strong>{searchState.error.term}</strong>. Please
            notify dev team.
          </div>
          <div>{searchState.error.message}</div>
        </Alert>
      )}
      <MatchCollection
        matchedCollections={renewalCalendarCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={{ "Biz Form - DBA Tasks": businessFormationMatches }}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={envCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={certCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={fundingCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={roadmapsCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={taskCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={calendarCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={dashboardCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={miscCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={anytimeActionCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={{ "Page Metadata": [] }}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={{ "Login Support Page": [] }}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={{ "Spell Check Exceptions": [] }}
        groupedConfigMatches={groupedConfigMatches}
      />
      <MatchCollection
        matchedCollections={staticSiteContentCollection}
        groupedConfigMatches={groupedConfigMatches}
      />
    </div>
  );

  return (
    <PageSkeleton>
      <PageSeo title={getNextSeoTitle("Search")} noindex={true} />
      <main>
        <SingleColumnContainer>
          <div className="margin-y-3">
            {isAuthed ? (
              authedView
            ) : (
              <MgmtAuth password={password} setIsAuthed={setIsAuthed} setPassword={setPassword} />
            )}
          </div>
        </SingleColumnContainer>
      </main>
    </PageSkeleton>
  );
};

export const getStaticProps = async (): Promise<GetStaticPropsResult<Props>> => {
  return {
    props: {
      netlifyConfig: getNetlifyConfig(),
      noAuth: true,
      tasks: loadAllTasksOnly(),
      licenseTasks: loadAllLicenseTasks(),
      raffleBingoSteps: loadAllRaffleBingoSteps(),
      municipalTasks: loadAllMunicipalTasks(),
      envTasks: loadAllEnvironmentTasks(),
      certifications: loadAllCertifications(),
      archivedCertifications: loadAllArchivedCertifications(),
      fundings: loadAllFundings(),
      webflowLicenses: loadAllWebflowLicenses(),
      filings: loadAllFilings(),
      roadmapDisplayContent: loadRoadmapSideBarDisplayContent(),
      contextualInfo: loadAllContextualInfo(),
      archivedContextualInfo: loadAllArchivedContextualInfo(),
      licenseCalendarEvents: loadAllLicenseCalendarEvents(),
      xrayRenewalCalendarEvent: loadXrayRenewalCalendarEvent(),
      anytimeActionTasks: loadAllAnytimeActionTasks(),
      anytimeActionLicenseReinstatements: loadAllAnytimeActionLicenseReinstatements(),
      pageMetaData: loadAllPageMetadata(),
      cmsConfig: loadCmsConfig(),
      formationDbaContent: loadFormationDbaContent(),
      addOns: loadAllAddOns(),
      industries: getIndustries(),
      categories: loadAllCategories(),
      covids: loadAllCovids(),
      faqs: loadAllFaqs(),
      pages: loadAllPages(),
      recents: loadAllRecents(),
      tropicalStormIda: loadAllTropicalStormIda(),
    },
  };
};

export default SearchContentPage;
