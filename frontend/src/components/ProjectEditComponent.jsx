import { useState, useRef, useEffect } from "react";
import { createProjectAttachment, updateProject, archiveProject, unarchiveProject } from "../services/projectService.js";
import AttachmentIcon from "../components/icons/AttachmentIcon.jsx";
import URLComponent, { formatLinksWithNewLines } from "./URLComponent.jsx";
import DescriptionEditComponent from "./DescriptionEditComponent.jsx";
import AttachmentChipComponent from "./AttachmentChipComponent.jsx";
import { ATTACHMENT_ACCEPT, uploadAttachments, removeAttachment } from "../utils/attachmentActions.js";
import { useScrollErrorIntoView } from "../utils/scrollHelpers.js";
import { useEditableDescription } from "../utils/useEditableDescription.js";

function ProjectEditComponent({ project, renderMobileBackButton,
    iconSize, user, syncUpdates }) {

    const [titleError, setTitleError] = useState("");
    const [attachmentError, setAttachmentError] = useState("");
    const [deletingAttachmentId, setDeletingAttachmentId] = useState(null);

    const titleErrorRef = useRef(null);
    const attachmentErrorRef = useRef(null);
    const isEditingDescriptionRef = useRef(false);

    const [projectData, setProjectData] = useState({
        projectName: project?.projectName || "",
        projectDescription: project?.projectDescription || "",
        archived: Boolean(project?.archived),
    });

    const debounceTimeoutRef = useRef(null);
    const lastValidTitleRef = useRef(project?.projectName || "");

    const {
        isEditingDescription,
        setIsEditingDescription,
        descriptionTextareaRef,
        descriptionPreviewRef,
        handleDescriptionPreviewClick,
        resizeDescriptionPreservingScroll,
    } = useEditableDescription(projectData.projectDescription);

    useScrollErrorIntoView(titleError, titleErrorRef);
    useScrollErrorIntoView(attachmentError, attachmentErrorRef);

    useEffect(() => {
        isEditingDescriptionRef.current = isEditingDescription;
    }, [isEditingDescription]);

    useEffect(() => {
        setProjectData((prev) => ({
            projectName: project?.projectName || "",
            projectDescription: isEditingDescriptionRef.current
                ? prev.projectDescription
                : (project?.projectDescription || ""),
            archived: Boolean(project?.archived),
        }));
        lastValidTitleRef.current = project?.projectName || "";
    }, [project]);

    useEffect(() => {
        return () => {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
        };
    }, []);

    const submitProjectUpdate = async (updatedProjectData) => {
        try {
            await updateProject(project.id, {
                projectName: updatedProjectData.projectName,
                projectDescription: updatedProjectData.projectDescription
            });
            await syncUpdates();
        } catch (error) {
            console.error("Failed to update project: ", error);
        }
    };

    const scheduleDescriptionSave = (formattedDescription) => {
        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }
        debounceTimeoutRef.current = setTimeout(() => {
            submitProjectUpdate({
                ...projectData,
                projectDescription: formattedDescription,
            });
        }, 1000);
    };

    const handleDescriptionChange = (eventOrText) => {
        const rawValue = typeof eventOrText === "string"
            ? eventOrText
            : eventOrText.target.value;
        const value = rawValue === "" ? null : rawValue;
        const formattedValue = typeof value === "string"
            ? formatLinksWithNewLines(value)
            : value;

        const updatedProjectData = {
            ...projectData,
            projectDescription: value,
        };

        setProjectData(updatedProjectData);
        resizeDescriptionPreservingScroll();

        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }
        debounceTimeoutRef.current = setTimeout(() => {
            submitProjectUpdate({
                ...updatedProjectData,
                projectDescription: formattedValue,
            });
        }, 1000);
    };

    const handleBlur = (e) => {
        const { name, value } = e.target;
        if (name === "projectDescription") {
            setIsEditingDescription(false);
        }
        if (name === "projectName" || name === "projectDescription") {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }

            const nextValue = name === "projectDescription" ? formatLinksWithNewLines(value) : value;
            const propValue = name === "projectName" ? project?.projectName : project?.projectDescription;
            if ((nextValue || "") !== (propValue || "")) {
                const currentData = {
                    ...projectData,
                    [name]: nextValue
                };
                setProjectData(currentData);
                submitProjectUpdate(currentData);
            } else if (name === "projectDescription" && nextValue !== value) {
                setProjectData(prev => ({
                    ...prev,
                    projectDescription: nextValue
                }));
            }
        }
    };

    const handleArchiveToggle = async (e) => {
        const isArchiving = e.target.value === "true";
        setProjectData(prev => ({ ...prev, archived: isArchiving }));

        try {
            if (isArchiving) {
                await archiveProject(project.id);
            } else {
                await unarchiveProject(project.id);
            }
            await syncUpdates();
        } catch (error) {
            console.error("Failed to update archive status:", error);
            setProjectData(prev => ({ ...prev, archived: Boolean(project?.archived) }));
        }
    };

    const handleChange = async (e) => {
        const { name, value: rawValue, files } = e.target;

        if (name === "projectName") {
            if (!rawValue.trim()) {
                setTitleError("Title is required.");

                setProjectData(prev => ({
                    ...prev,
                    projectName: lastValidTitleRef.current
                }));

                setTimeout(() => {
                    setTitleError("");
                }, 3000);

                return;
            }

            lastValidTitleRef.current = rawValue;
            setTitleError("");
        }

        if (name === "attachments") {
            await uploadAttachments({
                files,
                inputElement: e.target,
                uploadFn: (attachmentData) => createProjectAttachment(project.id, attachmentData),
                onSuccess: syncUpdates,
                onError: (message) => {
                    setAttachmentError(message);
                    if (message) {
                        setTimeout(() => setAttachmentError(""), 4000);
                    }
                },
            });
            return;
        }

        const value = rawValue === "" ? null : rawValue;
        const formattedValue = name === "projectDescription" && typeof value === "string"
            ? formatLinksWithNewLines(value)
            : value;

        const updatedProjectData = {
            ...projectData,
            [name]: value
        };

        setProjectData(updatedProjectData);

        if (name === "projectDescription") {
            resizeDescriptionPreservingScroll();
        }

        if (name === "projectName" || name === "projectDescription") {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
            debounceTimeoutRef.current = setTimeout(() => {
                submitProjectUpdate({
                    ...updatedProjectData,
                    [name]: formattedValue
                });
            }, 1000);
        } else {
            await submitProjectUpdate(updatedProjectData);
        }
    };

    const handleAttachmentDelete = async (attachmentId) => {
        await removeAttachment(attachmentId, syncUpdates);
    };

    return (
        <div className="project-edit">
            <form onSubmit={(e) => e.preventDefault()}>
                <div className="form-title">
                    {renderMobileBackButton()}
                    <h4>
                        <input type="text" name="projectName" onBlur={handleBlur}
                            value={projectData.projectName} onChange={handleChange}
                        />
                    </h4>
                </div>
                {titleError && (
                    <div className="error-message" ref={titleErrorRef}>
                        <p className="error">{titleError}</p>
                    </div>
                )}
                <div className="form-input">
                    <div className="form-element">
                        {isEditingDescription ? (
                            <DescriptionEditComponent onBlur={handleBlur}
                                name="projectDescription" size={iconSize}
                                value={projectData.projectDescription || ""}
                                textareaRef={descriptionTextareaRef}
                                onChangeText={handleDescriptionChange}
                                onResize={resizeDescriptionPreservingScroll}
                                onScheduleSave={scheduleDescriptionSave}
                                placeholder="Enter description"
                            />
                        ) : (
                            <div ref={descriptionPreviewRef} className="description-preview"
                                onClick={handleDescriptionPreviewClick}
                            >
                                <URLComponent text={projectData.projectDescription} placeholder={"Enter description"} />
                            </div>
                        )}
                    </div>
                    <div className="form-element">
                        <label>Status:</label>
                        <select name="archived" onChange={handleArchiveToggle}
                            value={projectData.archived ? "true" : "false"}
                        >
                            <option value="false">Active</option>
                            <option value="true">Archived</option>
                        </select>
                    </div>
                    <div className="form-element attach">
                        <div className="inline-form-element">
                            <p className="attachments-title">Attachments:</p>
                            <label htmlFor={`project-${project.id}-attachment`} className="attachment-label">
                                <AttachmentIcon size={iconSize} />
                            </label>
                            <input type="file" name="attachments" className="attachment-input"
                                accept={ATTACHMENT_ACCEPT} onChange={handleChange}
                                id={`project-${project.id}-attachment`} multiple
                            />
                        </div>
                        {project?.attachments && project?.attachments.length > 0 && (
                            <div className="listed-attachments">
                                {project.attachments.map((file) => (
                                    <AttachmentChipComponent key={file.id} file={file}
                                        user={user} iconSize={iconSize}
                                        isConfirmingDelete={deletingAttachmentId === file.id}
                                        onRequestDelete={(id) => setDeletingAttachmentId(id)}
                                        onConfirmDelete={async (id) => {
                                            await handleAttachmentDelete(id);
                                            setDeletingAttachmentId(null);
                                        }}
                                        onCancelDelete={() => setDeletingAttachmentId(null)}
                                    />
                                ))}
                            </div>
                        )}
                        {attachmentError && (
                            <div className="error-message" ref={attachmentErrorRef}>
                                <p className="error">{attachmentError}</p>
                            </div>
                        )}
                    </div>
                </div>
            </form>
        </div>
    );
}

export default ProjectEditComponent;