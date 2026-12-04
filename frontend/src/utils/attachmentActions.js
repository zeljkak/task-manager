import { ALLOWED_EXTENSIONS, isFileAllowed } from "./fileValidation.js";
import { deleteAttachment } from "../services/attachmentService.js";

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

export async function uploadAttachments({
    files,
    inputElement,
    uploadFn,
    onSuccess,
    onError,
}) {
    const fileList = [...(files || [])];
    if (fileList.length === 0) return;

    const resetInput = () => {
        if (inputElement) {
            inputElement.value = "";
        }
    };

    const invalidFile = fileList.find((file) => !isFileAllowed(file));
    if (invalidFile) {
        onError(`"${invalidFile.name}" has an invalid file type.`);
        resetInput();
        return;
    }

    const oversizedFile = fileList.find((file) => file.size > MAX_ATTACHMENT_SIZE);
    if (oversizedFile) {
        onError(`"${oversizedFile.name}" exceeds the 10 MB limit.`);
        resetInput();
        return;
    }

    try {
        const attachmentData = new FormData();
        fileList.forEach((file) => {
            attachmentData.append("file", file);
        });

        await uploadFn(attachmentData);
        onError("");
        if (onSuccess) {
            await onSuccess();
        }
    } catch (error) {
        console.error("Failed to upload attachments: ", error);
        const serverError =
            error.response?.data?.message ||
            error.response?.data?.error ||
            "Failed to upload file.";
        onError(serverError);
    } finally {
        resetInput();
    }
}

export async function removeAttachment(attachmentId, onSuccess) {
    try {
        await deleteAttachment(attachmentId);
        if (onSuccess) {
            await onSuccess();
        }
    } catch (error) {
        console.error("Failed to delete attachment: ", error);
    }
}