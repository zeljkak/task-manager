import api from "../api/axios";

export async function getTasks(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) {
          params.append(key,value);
      }
  });

  const response = await api.get(`/tasks?${params.toString()}`);
  return response.data;
};

export async function getDeletedTasks(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) {
          params.append(key,value);
      }
  });

  const response = await api.get(`/tasks/deleted?${params.toString()}`);
  return response.data;
};

export const createTask = (taskData) => {
  return api.post(
    `/tasks/create_task`, taskData
  );
};

export const createTaskAttachment = (taskId, files) => {
  return api.post(
    `/tasks/${taskId}/attachments`, files
  );
};

export const getTask = (taskId) => {
  return api.get(
    `/tasks/${taskId}`
  );
};

export const deleteTask = (taskId) => {
  return api.delete(
    `/tasks/${taskId}`
  );
};

export const restoreTask = (taskId) => {
  return api.patch(
    `/tasks/restore/${taskId}`
  );
};

export async function updateTask(taskId, update = {}) {
  const response = await api.patch(`/tasks/${taskId}`, update);
  return response.data;
}

export const getTaskComments = (taskId) => {
  return api.get(
    `/tasks/${taskId}/comments`
  );
};

export const createTaskComment = (taskId, comment) => {
  return api.post(
    `/tasks/${taskId}/comments`, comment
  );
};

export const followTask = (taskId) => {
  return api.post(
    `/tasks/${taskId}/follow`
  );
};

export const unfollowTask = (taskId) => {
  return api.delete(
    `/tasks/${taskId}/follow`
  );
};

export const createRelation = (taskId, relatedTaskId) => {
  return api.post(`/tasks/${taskId}/related`, {
        relatedTaskId: Number(relatedTaskId)
    });
};

export const deleteRelation = (taskId, relatedTaskId) => {
  return api.delete(`/tasks/${taskId}/related`, {
    data: { relatedTaskId },
  });
};

export const getDeletedTask = (taskId) => {
  return api.get(
    `/tasks/deleted/${taskId}`
  );
};

export const getDeletedTaskComments = (taskId) => {
  return api.get(
    `/tasks/deleted/${taskId}/comments`
  );
};