import api from "../api/axios";

export const restoreRequest = (email) => {
  return api.post(
    `/users/restore-request`,
      email
  );
};

export const checkTokenForRestore = (token) => {
  return api.get(
    `/users/restore/${token}`
  );
};

export const restoreAccount = (token) => {
  return api.post(
    `/users/restore/${token}`
  );
};

export const getProfile = (skipRefresh = false) => {
  return api.get(
    `/users/profile`, {
        skipRefresh,
    });
};

export const changePassword = (data) => {
  return api.post(
    `/users/change-password`,
      data
  );
};

export const getUsers = () => {
  return api.get(
    `/users`
  );
};

export const deleteAccount = () => {
  return api.delete(
    `/users/delete`
  );
};

export const updateUser = (data) => {
  return api.post(
    `/users/update`,
      data
  );
};

export const uploadAvatar = (file) => {
  const formData = new FormData();
  formData.append("file", file);

  return api.post(`/users/avatar`, formData);
};

export const updateAvatarPosition = ({ attachmentId, posX, posY }) => {
  return api.patch(`/users/avatar`, {
    attachmentId,
    posX,
    posY,
  });
};