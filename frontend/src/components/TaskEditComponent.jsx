import { useState, useRef, useEffect } from "react";
import { createTaskAttachment, updateTask } from "../services/taskService.js";
import TaskCommentsComponent from "./TaskCommentsComponent.jsx";
import FollowTaskComponent from "./FollowTaskComponent.jsx";
import DatePickerComponent from "./DatePickerComponent.jsx";
import URLComponent, { formatLinksWithNewLines } from "./URLComponent.jsx";
import DescriptionEditComponent from "./DescriptionEditComponent.jsx";
import AttachmentIcon from "./icons/AttachmentIcon.jsx";
import { ATTACHMENT_ACCEPT, uploadAttachments, removeAttachment } from "../utils/attachmentActions.js";
import { useScrollErrorIntoView } from "../utils/scrollHelpers.js";
import { useEditableDescription } from "../utils/useEditableDescription.js";
import AttachmentChipComponent from "./AttachmentChipComponent.jsx";

function TaskEditComponent({ task, renderMobileBackButton, iconSize, user,
    syncUpdates, users = [], statuses = [],
    priorities = [], projects = [], relationError }) {

    const [titleError, setTitleError] = useState("");
    const [attachmentError, setAttachmentError] = useState("");
    const [noDueDate, setNoDueDate] = useState(!task?.dueDate);
    const [deletingAttachmentId, setDeletingAttachmentId] = useState(null);

    const titleErrorRef = useRef(null);
    const relationErrorRef = useRef(null);
    const attachmentErrorRef = useRef(null);
    const isEditingDescriptionRef = useRef(false);

    const [taskData, setTaskData] = useState({
        title: task?.title || "",
        description: task?.description || "",
        assignedToId: task?.assignedTo?.id || "",
        statusId: task?.statusId || "",
        priorityId: task?.priority?.id || null,
        projectId: task?.project?.id || null,
        estimatedHours: task?.estimatedHours || null,
        dueDate: task?.dueDate || "",
    });

    const dateTimeoutRef = useRef(null);
    const debounceTimeoutRef = useRef(null);
    const lastValidTitleRef = useRef(task?.title || "");

    const {
        isEditingDescription,
        setIsEditingDescription,
        descriptionTextareaRef,
        descriptionPreviewRef,
        handleDescriptionPreviewClick,
        resizeDescriptionPreservingScroll,
    } = useEditableDescription(taskData.description);

    useScrollErrorIntoView(titleError, titleErrorRef);
    useScrollErrorIntoView(relationError, relationErrorRef);
    useScrollErrorIntoView(attachmentError, attachmentErrorRef);

    useEffect(() => {
        isEditingDescriptionRef.current = isEditingDescription;
    }, [isEditingDescription]);

    useEffect(() => {
        setTaskData((prev) => ({
            title: task?.title || "",
            description: isEditingDescriptionRef.current
                ? prev.description
                : (task?.description || ""),
            assignedToId: task?.assignedTo?.id || "",
            statusId: task?.statusId || "",
            priorityId: task?.priority?.id || null,
            projectId: task?.project?.id || null,
            estimatedHours: task?.estimatedHours || null,
            dueDate: task?.dueDate || "",
        }));
        setNoDueDate(!task?.dueDate);
        lastValidTitleRef.current = task?.title || "";
    }, [task]);

    useEffect(() => {
        return () => {
            if (dateTimeoutRef.current) {
                clearTimeout(dateTimeoutRef.current);
            }
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
        };
    }, []);

    const handleCheckboxChange = async (e) => {
        const isChecked = e.target.checked;
        const newNoDueDateStatus = !isChecked;
        setNoDueDate(newNoDueDateStatus);

        let finalDate = "";

        if (!newNoDueDateStatus) {
            const today = new Date();
            finalDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        } else {
            finalDate = null;
        }

        const updatedTaskData = {
            ...taskData,
            dueDate: finalDate
        };
        setTaskData(updatedTaskData);

        if (dateTimeoutRef.current) {
            clearTimeout(dateTimeoutRef.current);
        }

        try {
            const payload = { ...updatedTaskData };

            await updateTask(task.id, payload);
            await syncUpdates();
        } catch (error) {
            console.error("Failed to update due date: ", error);
        }
    };

    const submitTaskUpdate = async (updatedTaskData) => {
        try {
            const payload = { ...updatedTaskData };

            if (!payload.dueDate) {
                payload.dueDate = null;
            }

            await updateTask(task.id, payload);
            await syncUpdates();
        } catch (error) {
            console.error("Failed to update task: ", error);
        }
    };

    const scheduleDescriptionSave = (formattedDescription) => {
        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }
        debounceTimeoutRef.current = setTimeout(() => {
            submitTaskUpdate({
                ...taskData,
                description: formattedDescription,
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

        const updatedTaskData = {
            ...taskData,
            description: value,
        };

        setTaskData(updatedTaskData);
        resizeDescriptionPreservingScroll();

        if (debounceTimeoutRef.current) {
            clearTimeout(debounceTimeoutRef.current);
        }
        debounceTimeoutRef.current = setTimeout(() => {
            submitTaskUpdate({
                ...updatedTaskData,
                description: formattedValue,
            });
        }, 1000);
    };

    const handleBlur = (e) => {
        const { name, value } = e.target;
        if (name === "description") {
            setIsEditingDescription(false);
        }
        if (name === "title" || name === "description") {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }

            const nextValue = name === "description" ? formatLinksWithNewLines(value) : value;
            const propValue = name === "title" ? task?.title : task?.description;
            if ((nextValue || "") !== (propValue || "")) {
                const currentData = {
                    ...taskData,
                    [name]: nextValue
                };
                setTaskData(currentData);
                submitTaskUpdate(currentData);
            } else if (name === "description" && nextValue !== value) {
                setTaskData(prev => ({
                    ...prev,
                    description: nextValue
                }));
            }
        }
    };

    const handleChange = async (e) => {
        const { name, value: rawValue, files } = e.target;

        if (name === "title") {
            if (!rawValue.trim()) {
                setTitleError("Title is required.");

                setTaskData(prev => ({
                    ...prev,
                    title: lastValidTitleRef.current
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
                uploadFn: (attachmentData) => createTaskAttachment(task.id, attachmentData),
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

        const value = (name.endsWith("Id") || name === "estimatedHours" || name === "dueDate") && rawValue === "" ? null : rawValue;
        const formattedValue = name === "description" && typeof value === "string"
            ? formatLinksWithNewLines(value)
            : value;

        const updatedTaskData = {
            ...taskData,
            [name]: value
        };

        setTaskData(updatedTaskData);

        if (name === "description") {
            resizeDescriptionPreservingScroll();
        }

        if (name === "title" || name === "description") {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
            debounceTimeoutRef.current = setTimeout(() => {
                submitTaskUpdate({
                    ...updatedTaskData,
                    [name]: formattedValue
                });
            }, 1000);
        } else {
            await submitTaskUpdate(updatedTaskData);
        }
    };

    const handleAttachmentDelete = async (attachmentId) => {
        await removeAttachment(attachmentId, syncUpdates);
    };

    return (
        <div className="task-edit">
            <form onSubmit={(e) => e.preventDefault()}>
                <div className="form-title">
                    {renderMobileBackButton()}
                    <h4>
                        <input type="text" name="title" onBlur={handleBlur}
                            value={taskData.title} onChange={handleChange}
                        />
                    </h4>
                    <FollowTaskComponent task={task} size={iconSize} onFollowChange={syncUpdates} />
                </div>
                {titleError && (
                    <div className="error-message" ref={titleErrorRef}>
                        <p className="error">{titleError}</p>
                    </div>
                )}
                {relationError && (
                    <div className={"error-message"} ref={relationErrorRef}>
                        <p className="error">
                            {relationError}
                        </p>
                    </div>
                )}
                <div className="form-input">
                    <div className="form-element">
                        {isEditingDescription ? (
                            <DescriptionEditComponent onBlur={handleBlur}
                                name="description" size={iconSize}
                                value={taskData.description || ""}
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
                                <URLComponent text={taskData.description} placeholder={"Enter description"} />
                            </div>
                        )}
                    </div>
                    <div className="form-element inline-form-element">
                        <label htmlFor={`assignee-task-${task.id}`}>Assignee:</label>
                        <select name="assignedToId" id={`assignee-task-${task.id}`}
                            value={taskData.assignedToId} onChange={handleChange}
                        >
                            {users.map(u => (
                                <option value={u.id} key={u.id}>{u.firstName} {u.lastName}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-element inline-form-element">
                        <label htmlFor={`task-status-task-${task.id}`}>Task status:</label>
                        <select name="statusId" id={`task-status-task-${task.id}`}
                            value={taskData.statusId} onChange={handleChange}
                        >
                            {statuses?.map(status => (
                                <option value={status.id} key={status.id}>
                                    {status.status.split("_").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="form-element inline-form-element">
                        <label htmlFor={`priority-task-${task.id}`}>Priority:</label>
                        <select name="priorityId" id={`priority-task-${task.id}`}
                            value={taskData.priorityId ?? ""} onChange={handleChange}
                        >
                            <option value="">Choose priority</option>
                            {priorities?.map(priority => (
                                <option value={priority.id} key={priority.id}>
                                    {priority.level.charAt(0).toUpperCase() + priority.level.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="form-element inline-form-element">
                        <label htmlFor={`project-task-${task.id}`}>Project:</label>
                        <select name="projectId" id={`project-task-${task.id}`}
                            value={taskData.projectId ?? ""} onChange={handleChange}
                        >
                            <option value="">Choose project</option>
                            {projects?.filter(project => !project.archived).map(project => (
                                <option value={project.id} key={project.id}>{project.projectName}</option>
                            ))}
                            {(() => {
                                const archivedProject = projects.find(
                                    project => project.archived && project.id === task.project?.id
                                );

                                return archivedProject ? (
                                    <option value={archivedProject.id} key={archivedProject.id}>
                                        {archivedProject.projectName} (Archived)
                                    </option>
                                ) : null;
                            })()}
                        </select>
                    </div>
                    <div className="form-element inline-form-element">
                        <label htmlFor={`estimated-hours-task-${task.id}`}>Estimated hours:</label>
                        <select name="estimatedHours" id={`estimated-hours-task-${task.id}`}
                            value={taskData.estimatedHours ?? ""} onChange={handleChange}
                        >
                            <option value="">Choose estimated hours</option>
                            {[1, 2, 3, 4, 5, 6, 7, 8].map(num => (
                                <option value={num} key={num}>{num}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-element inline-form-element">
                        <div>
                            <p className="due-date-text">Due date:</p>
                            <input type="checkbox" id="new-task-no-due-date" name="no-due-date"
                                checked={!noDueDate} onChange={handleCheckboxChange}
                            />
                        </div>
                        <div className="inline-due-date">
                            <label htmlFor="new-task-no-due-date">{noDueDate ? "Not set" : ""}</label>
                            {!noDueDate && (
                                <DatePickerComponent label="due-before"
                                    selected={taskData.dueDate}
                                    onChange={(date) => {
                                        if (!date) return;
                                        const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
                                        setTaskData(prev => ({
                                            ...prev,
                                            dueDate: formattedDate
                                        }));
                                        if (dateTimeoutRef.current) {
                                            clearTimeout(dateTimeoutRef.current);
                                        }
                                        dateTimeoutRef.current = setTimeout(() => {
                                            handleChange({ target: { name: "dueDate", value: formattedDate } });
                                        }, 200);
                                    }}
                                />
                            )}
                        </div>
                    </div>
                    <div className="form-element attach">
                        <div className="inline-form-element">
                            <p className="attachments-title">Attachments:</p>
                            <label htmlFor={`task-${task.id}-attachment`} className="attachment-label">
                                <AttachmentIcon size={iconSize} />
                            </label>
                            <input type="file" name="attachments" className="attachment-input"
                                accept={ATTACHMENT_ACCEPT} onChange={handleChange}
                                id={`task-${task.id}-attachment`} multiple
                            />
                        </div>
                        {task?.attachments && task?.attachments.length > 0 && (
                            <div className="listed-attachments">
                                {task.attachments.map((file) => (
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
            <TaskCommentsComponent taskId={task.id} user={user} iconSize={iconSize} onCommentUpdated={syncUpdates} />
        </div>
    );
}

export default TaskEditComponent;