"use client"

import React, { useState, useEffect, useRef, useCallback, Suspense, ReactNode } from "react"
import { useIsBelow, LG_BREAKPOINT } from "@/components/ui/use-mobile"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChevronLeft, ChevronRight, Trophy, Star, Zap, Target, Eye, Download, Save } from "lucide-react"
import { ResumeStudio } from "@/components/visual-editor/ResumeStudio"
import { HotkeysInfo } from "@/components/hotkeys-info"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PersonalInfoSection } from "@/components/personal-info-section"
import { EducationSection as EducationSectionComponent } from "@/components/education-section"
import { ExperienceSection as ExperienceSectionComponent } from "@/components/experience-section"
import { SkillsSection as SkillsSectionComponent } from "@/components/skills-section"
import { LanguagesSection as LanguagesSectionComponent } from "@/components/languages-section"
import { CertificationsSection as CertificationsSectionComponent } from "@/components/certifications-section"
import { ProjectsSection as ProjectsSectionComponent } from "@/components/projects-section"
import { SummarySection } from "@/components/summary-section"
import { CustomFieldsSection } from "@/components/custom-fields-section"
import { ReviewSection } from "@/components/review-section"
import { saveResumeData, getUserResumeCount, loadResumeData, deleteResume, getUserResumes } from "@/lib/supabase-functions"
import { ContinueResumeModal } from "@/components/continue-resume-modal"
import ResumePreview from "@/components/resume-preview"
import type {
  ResumeData,
  ResumeTemplate,
  EducationSection,
  ExperienceSection,
  SkillsSection,
  CustomSection,
  Section
} from "@/types/resume"
import { SECTION_TYPES } from "@/types/resume"
import { availableTemplates, googleTemplate } from "@/lib/templates"
import { getResumeDesign } from "@/lib/resume-designs"
import { useRouter } from "next/navigation"
import AIResumeModal from '../../../components/ai-resume-modal';
import { usePostDownloadReview } from "@/hooks/use-post-download-review";
import ManageCloudModal from '@/components/manage-cloud-modal';
import SaveResumeModal from '@/components/save-resume-modal';
import type { FC } from 'react'
import { CustomSection as CustomSectionComponent } from "@/components/custom-section"
import { useAuth } from "@/contexts/auth-context"
import { CREATE_RESUME_STEPS } from "@/app/constants/global"
import { LS_KEYS, setLocalStorageJSON, setLocalStorageItem, removeLocalStorageItems, getLocalStorageJSON, getLocalStorageItem, getValidResumeFromLocalStorage } from "@/utils/localstorage"
import { initializeSectionOrder, getSectionsWithCustomFields, separateSectionsAndCustomFields, generateDynamicSteps } from "@/utils/sectionOrdering"
import { CreateResumeHeader } from "@/components/CreateResumeHeader"
import { useTemplateSelector } from "@/hooks/use-template-selector";
import { useHotkeys } from "@/hooks/use-hotkeys";
import { useDraftAutosave } from "@/hooks/use-draft-autosave";
import { generateResumePDF } from "@/lib/pdf-generators"
import { sanitizeResumeData } from "@/utils/createResume"
import { createLocalResume, updateLocalResume, getLocalResumeById } from "@/lib/local-storage"
import { trackResumeDownloadToSheets } from "@/lib/google-sheets-tracker"
import { SHOW_ERROR, SHOW_SUCCESS } from "@/utils/toast"
import { MESSAGES } from "@/constants/messages"
import { sampleResume } from "@/lib/examples/resume-example"

const initialData: ResumeData = sampleResume //sampleResumeData

const CreateResumeContent: FC = () => {
  const { loading, user } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const resumeIdFromUrl = searchParams.get('id')
  const { triggerReviewModal, ReviewModalComponent } = usePostDownloadReview({ actionType: 'download' })
  // const { effectiveAiEnabled } = useAi()

  const [currentStep, setCurrentStep] = useState(0)
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set())
  const [resumeData, setResumeData] = useState<ResumeData>(initialData)
  const [selectedTemplate, setSelectedTemplate] = useState<ResumeTemplate>(googleTemplate)
  const template = useTemplateSelector(availableTemplates)

  const [showPreview, setShowPreview] = useState(false)
  // Below lg the preview is a dialog; at lg and above it is a side panel.
  // Measured via matchMedia after mount rather than window.innerWidth during
  // render, which would render a different tree than the server.
  const isBelowLg = useIsBelow(LG_BREAKPOINT)
  const [isSaving, setIsSaving] = useState(false)
  const [currentResumeId, setCurrentResumeId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [limitModalOpen, setLimitModalOpen] = useState(false)
  const [limitModalBusy, setLimitModalBusy] = useState(false)
  const [saveModalOpen, setSaveModalOpen] = useState(false)
  const [editorMode, setEditorMode] = useState<"guided" | "visual">("guided")
  const [continueModalOpen, setContinueModalOpen] = useState(false)
  const [continueBusy, setContinueBusy] = useState(false)
  const [savedCloudResume, setSavedCloudResume] = useState<{ id: string; title?: string; updated_at?: string; template_id?: string } | null>(null)

  // Generate dynamic steps based on current section order
  const steps = generateDynamicSteps(resumeData.sections, resumeData.custom);

  // Create a mapping from step ID to section type for dynamic navigation
  const stepToSectionType: Record<number, string> = {
    0: 'personal-info',      // Personal Info
    1: 'professional-summary', // Professional Summary
    10: 'review'             // Review
  }

  // Map section types to their step indices in the dynamic steps
  const sectionTypeToStepIndex: Record<string, number> = {}
  steps.forEach((step, index) => {
    if (step.id >= 2 && step.id <= 9) {
      // Map section step IDs to their current position
      if (step.id === 2) sectionTypeToStepIndex.education = index
      else if (step.id === 3) sectionTypeToStepIndex.experience = index
      else if (step.id === 4) sectionTypeToStepIndex.projects = index
      else if (step.id === 5) sectionTypeToStepIndex.skills = index
      else if (step.id === 6) sectionTypeToStepIndex.languages = index
      else if (step.id === 7) sectionTypeToStepIndex.certifications = index
      else if (step.id === 8) sectionTypeToStepIndex['custom-fields'] = index
      else if (step.id === 9) sectionTypeToStepIndex.custom = index
    }
  })

  useHotkeys([
    {
      keys: ['Control', 's'],
      callback: () => {
        saveToLocal();
        SHOW_SUCCESS({ title: 'Resume saved locally!' });
      },
    },
    {
      keys: ['Control', 'ArrowRight'],
      callback: () => {
        if (currentStep < steps.length - 1) {
          setCurrentStep(currentStep + 1);
        }
      },
    },
    {
      keys: ['Control', 'ArrowLeft'],
      callback: () => {
        if (currentStep > 0) {
          setCurrentStep(currentStep - 1);
        }
      },
    },
  ]);


  // Load data from localStorage when not editing a cloud resume (`id` in URL).
  // Depend only on `resumeIdFromUrl` so changing other query params (e.g. `template`) does not
  // re-apply stale localStorage over the user's current edits.
  useEffect(() => {
    if (resumeIdFromUrl) return

    const savedResumeData = getValidResumeFromLocalStorage()
    const savedCurrentStep = getLocalStorageItem(LS_KEYS.currentStep)
    const savedCompletedSteps = getLocalStorageJSON<number[]>(LS_KEYS.completedSteps, [])
    const savedResumeId = getLocalStorageItem(LS_KEYS.currentResumeId)

    if (savedResumeData) {
      setResumeData(savedResumeData)
    }
    if (savedCurrentStep) {
      setCurrentStep(parseInt(savedCurrentStep, 10))
    }
    if (savedCompletedSteps) {
      setCompletedSteps(new Set(savedCompletedSteps))
    }
    if (savedResumeId) {
      setCurrentResumeId(savedResumeId)

      // The draft is newer than the device-saved copy, which only changes on an
      // explicit save. Fall back to that copy when there is no draft.
      if (!savedResumeData && savedResumeId.startsWith('local_')) {
        const localResume = getLocalResumeById(savedResumeId)
        if (localResume) {
          setResumeData(localResume.data)
        }
      }
    }
  }, [resumeIdFromUrl])

  // Load cloud resume when `id` is present. Depend on resume id (not full searchParams) so
  // updating `template` in the URL does not refetch and wipe unsaved edits.
  useEffect(() => {
    if (!resumeIdFromUrl || loading) return

    loadResumeData(resumeIdFromUrl).then((result) => {
      if (result.success && result.data) {
        setResumeData(result.data)
        setCurrentResumeId(resumeIdFromUrl)
        removeLocalStorageItems(LS_KEYS.resumeData, LS_KEYS.currentStep, LS_KEYS.completedSteps, LS_KEYS.currentResumeId)
      } else {
        console.error('Failed to load cloud resume:', result)
      }
    }).catch((error) => {
      console.error('Error loading cloud resume:', error)
    })
  }, [resumeIdFromUrl, loading])

  useEffect(() => {
    setSelectedTemplate(template)
  }, [template])

  // Always land on the guided step form by default; the Visual (beta) editor is
  // opt-in per session via the header switcher (not persisted across reloads).

  // On every page load/refresh: if a logged-in user already has a resume saved
  // to their account (and isn't opening a specific one via `?id=`), offer to
  // continue it. The ref guard resets on each mount, so it shows once per
  // refresh — not on in-page auth/state changes within the same load.
  const continuePromptedRef = useRef(false)
  useEffect(() => {
    if (loading || !user || resumeIdFromUrl) return
    if (continuePromptedRef.current) return
    continuePromptedRef.current = true

    let cancelled = false
    getUserResumes()
      .then((res) => {
        if (cancelled) return
        const latest = res.success && Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null
        if (latest) {
          setSavedCloudResume({ id: latest.id, title: latest.title, updated_at: latest.updated_at, template_id: latest.template_id })
          setContinueModalOpen(true)
        }
      })
      .catch(() => { })
    return () => { cancelled = true }
  }, [user, loading, resumeIdFromUrl])

  const handleContinueSaved = async () => {
    if (!savedCloudResume) return
    setContinueBusy(true)
    try {
      const res = await loadResumeData(savedCloudResume.id)
      if (res.success && res.data) {
        setResumeData(res.data)
        setCurrentResumeId(savedCloudResume.id)
        const t = availableTemplates.find((tpl) => tpl.id === savedCloudResume.template_id)
        if (t) setSelectedTemplate(t)
        setCurrentStep(0)
        removeLocalStorageItems(LS_KEYS.resumeData, LS_KEYS.currentStep, LS_KEYS.completedSteps, LS_KEYS.currentResumeId)
        setContinueModalOpen(false)
      } else {
        SHOW_ERROR({ title: "Could not load your saved resume", description: res.error || "Please try again." })
      }
    } finally {
      setContinueBusy(false)
    }
  }

  const handleStartNew = () => {
    setContinueModalOpen(false)
  }

  const handleStudioSelectTemplate = useCallback((id: string) => {
    const t = availableTemplates.find((x) => x.id === id)
    if (!t) return
    setSelectedTemplate(t)
    const params = new URLSearchParams(searchParams.toString())
    params.set("template", id)
    router.replace(`${window.location.pathname}?${params.toString()}`, { scroll: false })
  }, [searchParams, router])

  // Stable callbacks so the (heavy) studio doesn't re-render when unrelated state
  // (e.g. opening the download modal) changes — this was causing the download lag.
  const handleStudioExport = useCallback(() => setSaveModalOpen(true), [])
  const handleStudioExit = useCallback(() => setEditorMode("guided"), [])


  // Save to local storage
  const saveToLocal = useCallback(() => {
    try {
      setLocalStorageJSON(LS_KEYS.resumeData, resumeData)
      setLocalStorageItem(LS_KEYS.currentStep, currentStep.toString())
      setLocalStorageJSON(LS_KEYS.completedSteps, Array.from(completedSteps))
      if (currentResumeId) {
        setLocalStorageItem(LS_KEYS.currentResumeId, currentResumeId)
      }
    } catch (error) {
      console.error('Error saving to local storage:', error)
    }
  }, [resumeData, currentStep, completedSteps, currentResumeId])

  // Untouched initial state is what renders before the stored draft has loaded,
  // so saving it would overwrite that draft with the sample resume.
  const isUntouched = resumeData === initialData && currentStep === 0 && completedSteps.size === 0
  useDraftAutosave(isUntouched ? null : saveToLocal)

  // Download resume as PDF
  const downloadResume = async () => {
    try {
      const filename = `${resumeData.basics?.name || 'resume'}_${new Date().toISOString().split('T')[0]}.pdf`
      await generateResumePDF({
        resumeData,
        template: selectedTemplate,
        filename
      })
      SHOW_SUCCESS({ title: MESSAGES.RESUME_DOWNLOAD_SUCCESS })

      // Track the download in Google Sheets
      trackResumeDownloadToSheets({ ...resumeData, template: selectedTemplate }, !!user);

      // Trigger review modal after successful download
      setTimeout(() => {
        triggerReviewModal()
      }, 1000) // Small delay to let the success toast show
    } catch (error) {
      console.error('Error downloading resume:', error)
      SHOW_ERROR({ title: MESSAGES.RESUME_DOWNLOAD_FAILED })
    }
  }

  // Save handlers
  const onChooseLocal = async () => {
    try {
      let savedResume

      if (currentResumeId && currentResumeId.startsWith('local_')) {
        // Update existing local resume
        savedResume = updateLocalResume(currentResumeId, resumeData)
        if (!savedResume) {
          throw new Error('Failed to update local resume')
        }
      } else {
        // Create new local resume
        savedResume = createLocalResume(resumeData)
      }

      setCurrentResumeId(savedResume.id)
      // saveToLocal below still holds the previous id until the next render.
      setLocalStorageItem(LS_KEYS.currentResumeId, savedResume.id)

      // Also save to localStorage for immediate access
      await saveToLocal()

      // Auto-download after successful save
      await downloadResume()

      setSaveModalOpen(false)
      // Don't redirect to profile, let user stay on page
    } catch (error) {
      console.error('Error saving local resume:', error)
      SHOW_ERROR({ title: "Failed to save locally", description: "Error saving resume to local storage" })
    }
  };

  const onChooseCloudCreate = async () => {
    setIsSaving(true)
    try {
      const res = await saveResumeData(resumeData)
      if (res.success && res.data) {
        setCurrentResumeId((res.data as any).id)
        removeLocalStorageItems(LS_KEYS.resumeData, LS_KEYS.currentStep, LS_KEYS.completedSteps, LS_KEYS.currentResumeId)

        // Auto-download after successful save
        await downloadResume()

        setSaveModalOpen(false)
        // Don't redirect to profile, let user stay on page
      } else {
        SHOW_ERROR({ title: "Failed to save resume", description: res.message || "Unknown error occurred" })
      }
    } finally {
      setIsSaving(false)
    }
  };

  const onChooseCloudUpdate = async (resumeId: string) => {
    setIsSaving(true)
    try {
      const res = await saveResumeData(resumeData, resumeId)
      if (res.success && res.data) {
        setCurrentResumeId((res.data as any).id)
        removeLocalStorageItems(LS_KEYS.resumeData, LS_KEYS.currentStep, LS_KEYS.completedSteps, LS_KEYS.currentResumeId)

        // Auto-download after successful save
        await downloadResume()

        setSaveModalOpen(false)
        // Don't redirect to profile, let user stay on page
      } else {
        SHOW_ERROR({ title: "Failed to update resume", description: res.message || "Unknown error occurred" })
      }
    } finally {
      setIsSaving(false)
    }
  };

  const handleConfirmDeleteAndRetry = async (toDelete: string[]) => {
    setLimitModalBusy(true)
    try {
      // Delete selected, then retry save
      for (const id of toDelete) {
        await deleteResume(id as string)
      }
      const res = await saveResumeData(resumeData, currentResumeId || undefined)
      if (res.success && res.data) {
        setLimitModalOpen(false)
        setCurrentResumeId((res.data as any).id)
        removeLocalStorageItems(LS_KEYS.resumeData, LS_KEYS.currentStep, LS_KEYS.completedSteps, LS_KEYS.currentResumeId)
        router.push('/profile')
      } else {
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLimitModalBusy(false)
    }
  };



  const handleResumeDataUpdate = (updates: Partial<ResumeData> | ((prev: ResumeData) => ResumeData)) => {
    if (typeof updates === 'function') {
      setResumeData(updates);
    } else {
      setResumeData(prevData => ({
        ...prevData,
        ...updates,
        basics: {
          ...prevData.basics,
          ...(updates.basics || {}),
        },
        custom: updates.custom !== undefined ? updates.custom : prevData.custom,
        sections: updates.sections || prevData.sections,
      }));
    }
  };

  // AI Resume Data Handler
  const handleAIResumeData = (aiData: ResumeData) => {
    const updatedData: ResumeData = {
      basics: {
        ...resumeData.basics,
        ...aiData.basics,
      },
      custom: { ...resumeData.custom, ...aiData.custom },
      sections: resumeData.sections.map(existingSection => {
        const aiSection = aiData.sections.find(s => s.type === existingSection.type);
        if (!aiSection) return existingSection;

        const baseSection = {
          id: existingSection.id,
          title: existingSection.title,
          type: existingSection.type
        };

        switch (existingSection.type) {
          case SECTION_TYPES.EDUCATION:
            return {
              ...baseSection,
              type: SECTION_TYPES.EDUCATION,
              items: [
                ...(existingSection as EducationSection).items,
                ...(aiSection as EducationSection).items
              ]
            } as EducationSection;

          case SECTION_TYPES.EXPERIENCE:
            return {
              ...baseSection,
              type: SECTION_TYPES.EXPERIENCE,
              items: [
                ...(existingSection as ExperienceSection).items,
                ...(aiSection as ExperienceSection).items
              ]
            } as ExperienceSection;

          case SECTION_TYPES.SKILLS:
            return {
              ...baseSection,
              type: SECTION_TYPES.SKILLS,
              items: Array.from(new Set([
                ...(existingSection as SkillsSection).items,
                ...(aiSection as SkillsSection).items
              ]))
            } as SkillsSection;

          case SECTION_TYPES.CUSTOM:
            return {
              ...baseSection,
              type: SECTION_TYPES.CUSTOM,
              content: [...(existingSection as CustomSection).content]
            } as CustomSection;

          default:
            return existingSection;
        }
      })
    };

    // Update data and mark completed steps
    setResumeData(sanitizeResumeData(updatedData));

    // Mark completed steps based on dynamic step order
    const newCompletedSteps = new Set<number>();
    if (updatedData.basics.name && updatedData.basics.email) newCompletedSteps.add(0); // Personal info (always step 0)
    if (updatedData.basics.summary) newCompletedSteps.add(1); // Summary (always step 1)

    // Find dynamic step indices for sections
    const educationStepIndex = steps.findIndex(s => s.id === 2);
    const experienceStepIndex = steps.findIndex(s => s.id === 3);
    const projectsStepIndex = steps.findIndex(s => s.id === 4);
    const skillsStepIndex = steps.findIndex(s => s.id === 5);
    const languagesStepIndex = steps.findIndex(s => s.id === 6);
    const certificationsStepIndex = steps.findIndex(s => s.id === 7);

    const educationSection = updatedData.sections.find(s => s.type === SECTION_TYPES.EDUCATION) as EducationSection | undefined;
    if (educationSection?.items && educationSection.items.length > 0 && educationStepIndex >= 0) {
      newCompletedSteps.add(educationStepIndex);
    }

    const experienceSection = updatedData.sections.find(s => s.type === SECTION_TYPES.EXPERIENCE) as ExperienceSection | undefined;
    if (experienceSection?.items && experienceSection.items.length > 0 && experienceStepIndex >= 0) {
      newCompletedSteps.add(experienceStepIndex);
    }

    const projectsSection = updatedData.sections.find(s => s.type === SECTION_TYPES.PROJECTS) as any;
    if (projectsSection?.items && projectsSection.items.length > 0 && projectsStepIndex >= 0) {
      newCompletedSteps.add(projectsStepIndex);
    }

    const skillsSection = updatedData.sections.find(s => s.type === SECTION_TYPES.SKILLS) as SkillsSection | undefined;
    if (skillsSection?.items && skillsSection.items.length > 0 && skillsStepIndex >= 0) {
      newCompletedSteps.add(skillsStepIndex);
    }

    const certsSection = updatedData.sections.find(s => s.type === SECTION_TYPES.CERTIFICATIONS) as any;
    if (certsSection?.items && certsSection.items.length > 0 && certificationsStepIndex >= 0) {
      newCompletedSteps.add(certificationsStepIndex);
    }

    const languagesSection = updatedData.sections.find(s => s.type === SECTION_TYPES.LANGUAGES) as any;
    if (languagesSection?.items && languagesSection.items.length > 0 && languagesStepIndex >= 0) {
      newCompletedSteps.add(languagesStepIndex);
    }

    setCompletedSteps(newCompletedSteps);


  };

  const renderCurrentSection = () => {
    const currentStepId = steps[currentStep]?.id

    switch (currentStepId) {
      case 0:
        return <PersonalInfoSection data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 1:
        return <SummarySection data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 2:
        return <EducationSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 3:
        return <ExperienceSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 4:
        return <ProjectsSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 5: {
        const d = getResumeDesign(selectedTemplate.id)
        const supportsLevels = !!d && (d.skillStyle === "bars" || d.skillStyle === "dots")
        return <SkillsSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} supportsLevels={supportsLevels} />
      }
      case 6:
        return <LanguagesSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 7:
        return <CertificationsSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 8:
        return <CustomFieldsSection data={resumeData} onUpdate={handleResumeDataUpdate} onSave={saveToLocal} isDirty={false} />
      case 9:
        return <CustomSectionComponent data={resumeData} onUpdate={handleResumeDataUpdate} />
      case 10:
        return <ReviewSection data={resumeData} template={selectedTemplate} />
      default:
        return null
    }
  };

  const handleSectionReorder = (reorderedSections: Section[]) => {
    // Keep the custom-fields section in sections array to preserve its order
    // It will be filtered out only when saving to database
    handleResumeDataUpdate((prev: ResumeData) => ({
      ...prev,
      sections: reorderedSections,
      custom: prev.custom // Custom fields themselves don't change
    }))
  }

  // Initialize section order if not set and combine with custom fields
  // Keep custom-fields section if it exists, otherwise add it
  const sectionsWithOrder = initializeSectionOrder(resumeData.sections)
  const sectionsWithCustomFields = getSectionsWithCustomFields(
    sectionsWithOrder,
    resumeData.custom
  )


  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 md:bg-gradient-to-br md:from-purple-50 md:via-green-50 md:to-indigo-100">


      <div className="container mx-auto px-4 py-4 md:py-6">
        <CreateResumeHeader
          sectionsWithOrder={sectionsWithCustomFields}
          handleSectionReorder={handleSectionReorder}
          showPreview={showPreview}
          setShowPreview={setShowPreview}
          resumeData={resumeData}
          setResumeData={setResumeData}
          selectedTemplate={selectedTemplate}
          setSelectedTemplate={setSelectedTemplate}
          availableTemplates={availableTemplates}
          effectiveAiEnabled={false}
          setModalOpen={setModalOpen}
          onOpenDownload={() => setSaveModalOpen(true)}
          editorMode={editorMode}
          setEditorMode={setEditorMode}
          steps={steps}
          currentStep={currentStep}
          setCurrentStep={setCurrentStep}
          completedSteps={completedSteps}
        />

        {editorMode === "visual" ? (
          <ResumeStudio
            resumeData={resumeData}
            setResumeData={setResumeData}
            template={selectedTemplate}
            onSelectTemplate={handleStudioSelectTemplate}
            onExport={handleStudioExport}
            onExit={handleStudioExit}
          />
        ) : (
        <div className="grid grid-cols-1 gap-6 mt-0 pb-28 md:mt-6 md:pb-0">
          <div className={`grid min-w-0 grid-cols-1 gap-6 ${showPreview ? "lg:grid-cols-2" : "lg:grid-cols-4"}`}>
            {/* Desktop Sidebar Navigation */}
            {!showPreview && (
              <div className="hidden lg:block">
                <Card className="sticky top-32">
                  <CardHeader>
                    <div className="flex items-center justify-between w-full">
                      <CardTitle className="text-lg">Step {currentStep + 1} of {steps.length}</CardTitle>

                      {/* <HotkeysInfo /> */}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {steps.map((step, index) => (
                      <button
                        key={step.id}
                        onClick={() => setCurrentStep(index)}
                        className={`w-full text-left p-3 rounded-lg transition-all ${currentStep === index
                          ? "bg-primary text-primary-foreground"
                          : completedSteps.has(index)
                            ? "bg-green-100 text-green-800 hover:bg-green-200"
                            : "hover:bg-gray-100"
                          } `}
                      //  disabled={index > Math.max(...Array.from(completedSteps)) + 1}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{step.icon}</span>
                          <div>
                            <div className="font-medium">{step.title}</div>
                            <div className="text-xs opacity-75">{step.description}</div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Main Content */}
            <div className={`min-w-0 ${showPreview ? "lg:col-span-1" : "lg:col-span-3"}`}>
              <Card className="border-0 bg-transparent shadow-none md:min-h-[600px] md:border md:bg-card md:shadow-sm">
                {/* Desktop-only header; section components render their own title on mobile */}
                <CardHeader className="hidden md:block">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{steps[currentStep].icon}</span>
                    <div>
                      <CardTitle className="text-xl">{steps[currentStep].title}</CardTitle>
                      <CardDescription>{steps[currentStep].description}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="app-mobile-form p-0 md:p-6 md:pt-0">{renderCurrentSection()}</CardContent>
              </Card>

              {/* Navigation (desktop) */}
              <div className="hidden md:flex justify-between mt-6">
                <Button
                  variant="outline"
                  onClick={() => setCurrentStep(prev => prev - 1)}
                  disabled={currentStep === 0}
                  className="flex items-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous Step
                </Button>

                <Button
                  onClick={() => {
                    if (currentStep === steps.length - 1) {
                      setSaveModalOpen(true)
                    } else {
                      setCurrentStep(prev => prev + 1)
                    }
                  }}
                  disabled={isSaving}
                  className="flex items-center gap-2"
                >
                  {isSaving ? "Saving..." : currentStep === steps.length - 1 ? "Download resume" : "Next Step"}
                  {currentStep === steps.length - 1 ? <Download className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </Button>
              </div>
            </div>

            {/* Sticky step bar (mobile) */}
            <div
              className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] md:hidden"
              style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
            >
              <Button variant="outline" size="icon" onClick={() => setCurrentStep(prev => Math.max(0, prev - 1))} disabled={currentStep === 0} className="shrink-0" aria-label="Previous step">
                <ChevronLeft className="w-5 h-5" />
              </Button>
              <div className="flex-1">
                <div className="text-center text-xs font-medium text-gray-500">Step {currentStep + 1} of {steps.length}</div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded bg-gray-100">
                  <div className="h-full rounded bg-primary transition-all" style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }} />
                </div>
              </div>
              <Button
                onClick={() => { if (currentStep === steps.length - 1) setSaveModalOpen(true); else setCurrentStep(prev => prev + 1) }}
                disabled={isSaving}
                className="shrink-0 gap-1.5"
              >
                {currentStep === steps.length - 1 ? <><Download className="w-4 h-4" /> Download</> : <>Next <ChevronRight className="w-4 h-4" /></>}
              </Button>
            </div>

            {/* Preview Panel */}
            {showPreview && (
              <div className="lg:col-span-1">
                {/* On mobile: Dialog, On desktop: Regular panel */}
                {isBelowLg ? (
                  <Dialog open={showPreview} onOpenChange={setShowPreview}>
                    <DialogContent className="w-full sm:max-w-[95vw] h-[90vh] flex flex-col p-3 sm:p-6">
                      <DialogHeader>
                        <DialogTitle className="text-lg">Resume Preview</DialogTitle>
                      </DialogHeader>
                      <div className="grow overflow-y-auto">
                        <ResumePreview
                          resumeData={resumeData}
                          template={selectedTemplate}
                          onDataUpdate={handleResumeDataUpdate}
                          activeSection=""
                          setResumeData={setResumeData}
                          className="min-h-full"
                        />
                      </div>
                    </DialogContent>
                  </Dialog>
                ) : (
                  <Card className="sticky top-32 h-screen overflow-auto">
                    <CardHeader>
                      <CardTitle className="text-lg text-center">Resume preview</CardTitle>
                      <CardDescription className="text-center">
                        Switch between editable layout and the real PDF from pdf-lib.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResumePreview
                        resumeData={resumeData}
                        template={selectedTemplate}
                        onDataUpdate={handleResumeDataUpdate}
                        activeSection=""
                        setResumeData={setResumeData}
                      />
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      <AIResumeModal open={modalOpen} onOpenChange={setModalOpen} onResumeDataGenerated={handleAIResumeData} />
      <SaveResumeModal
        open={saveModalOpen}
        onOpenChange={setSaveModalOpen}
        data={{ resumeData, template: selectedTemplate, filename: resumeData.basics?.name || 'resume' }}
        onChooseLocal={onChooseLocal}
        onChooseCloudCreate={onChooseCloudCreate}
        onChooseCloudUpdate={onChooseCloudUpdate}
        busy={isSaving}
      />
      <ManageCloudModal
        open={limitModalOpen}
        onOpenChange={setLimitModalOpen}
        onConfirmDeleteAndRetry={handleConfirmDeleteAndRetry}
        onSaveLocally={onChooseLocal}
        loading={limitModalBusy}
      />
      <ContinueResumeModal
        open={continueModalOpen}
        onOpenChange={setContinueModalOpen}
        resume={savedCloudResume}
        onContinue={handleContinueSaved}
        onStartNew={handleStartNew}
        busy={continueBusy}
      />
      <ReviewModalComponent />
    </div>
  );
};

// Main component with Suspense boundary
export default function CreateResume() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-purple-600"></div>
      </div>
    }>
      <CreateResumeContent />
    </Suspense>
  );
}
