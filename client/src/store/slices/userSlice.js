import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";

import api from "../../api/axios";
import { getErrorMessage } from "../../utils/getErrorMessage";

export const getUsers = createAsyncThunk(
  "users/getAll",
  async ({ page, limit, search, status, sort }, thunkAPI) => {
    try {
      const response = await api.get(
        `/admin/users?page=${page}&limit=${limit}&search=${search}&status=${status}&sort=${sort}`
      );
      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        getErrorMessage(error, "Failed to load users. Please try again.")
      );
    }
  }
);

export const blockUser = createAsyncThunk(
  "users/block",
  async (id, thunkAPI) => {
    try {
      const response = await api.patch(`/admin/users/${id}/block`);
      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        getErrorMessage(error, "Failed to update user status. Please try again.")
      );
    }
  }
);

export const updateUser = createAsyncThunk(
  "users.updateUser",
  async ({ id, updateObj }, thunkAPI) => {
    try {
      const response = await api.put(`/admin/users/${id}/update`, updateObj);
      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        getErrorMessage(error, "Failed to update user. Please try again.")
      );
    }
  }
);

const initialState = {
  users: [],
  pagination: {},
  search: "",
  isLoading: false,
  isError: false,
  message: "",
};

const userSlice = createSlice({
  name: "users",
  initialState,
  reducers: {
    reset: (state) => {
      state.isLoading = false;
      state.isError = false;
      state.message = "";
    },
    setSearch: (state, action) => {
      state.search = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(getUsers.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(getUsers.fulfilled, (state, action) => {
        state.isLoading = false;
        state.users = action.payload.users;
        state.pagination = {
          page: action.payload.page,
          totalPages: action.payload.totalPages,
          totalUsers: action.payload.totalUsers,
        };
      })
      .addCase(getUsers.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
      })
      .addCase(blockUser.fulfilled, (state, action) => {
        const index = state.users.findIndex(
          (user) => user._id === action.payload.user._id
        );
        if (index !== -1) {
          state.users[index] = action.payload.user;
        }
      })

      .addCase(updateUser.fulfilled, (state, action) => {
        const index = state.users.findIndex(
          (user) => user._id === action.payload.user._id
        );
        state.users[index] = action.payload.user;

       
      });
  },
});

export const { reset, setSearch } = userSlice.actions;
export default userSlice.reducer;
