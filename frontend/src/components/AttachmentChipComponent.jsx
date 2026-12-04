import { createPortal } from "react-dom";
import AttachmentIcon from "./icons/AttachmentIcon.jsx";
import DeleteIcon from "./icons/DeleteIcon.jsx";

function AttachmentChipComponent({
    file,
    user,
    iconSize,
    isConfirmingDelete,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
}) {
    const isAuthor = Boolean(user?.id && file.createdBy?.id === user.id);

    return (
        <div className="attachment-chip">
            {isAuthor ? (
                isConfirmingDelete ? (
                    createPortal(
                        <div className="confirmation-overlay">
                            <div className="confirmation-div">
                                <p>
                                    Delete{" "}
                                    <a
                                        href={file.fileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="file-name"
                                    >
                                        {file.fileName}
                                    </a>
                                    ?
                                </p>
                                <div className="confirmation-actions">
                                    <button
                                        type="button"
                                        className="positive"
                                        onClick={() => onConfirmDelete(file.id)}
                                    >
                                        Yes
                                    </button>
                                    <button
                                        type="button"
                                        className="negative"
                                        onClick={onCancelDelete}
                                    >
                                        No
                                    </button>
                                </div>
                            </div>
                        </div>,
                        document.getElementById("content") || document.body
                    )
                ) : (
                    <>
                        <button
                            type="button"
                            onClick={() => onRequestDelete(file.id)}
                        >
                            <DeleteIcon size={iconSize} />
                        </button>
                        <a
                            href={file.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="file-name"
                        >
                            {file.fileName}
                        </a>
                    </>
                )
            ) : (
                <>
                    <span className="attachment-icon-wrapper">
                        <AttachmentIcon size={iconSize} />
                    </span>
                    <a
                        href={file.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="file-name"
                    >
                        {file.fileName}
                    </a>
                </>
            )}
        </div>
    );
}

export default AttachmentChipComponent;