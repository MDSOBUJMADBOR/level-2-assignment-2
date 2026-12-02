import { validationError } from "../../utils/AppError";
import {
  isNonEmptyString,
  isNonNegativeNumber,
  isPositiveInt,
  isValidDate,
  toNumber,
} from "../../utils/validation";
import type { CreateEventInput } from "./event.types";

export const validateCreateEvent = (body: Record<string, unknown>): CreateEventInput => {
  const { title, description, category, date, location, total_seats, price } = body;

  if (!isNonEmptyString(title)) throw validationError("title", "Title is required");
  if (!isNonEmptyString(description)) throw validationError("description", "Description is required");
  if (!isNonEmptyString(category)) throw validationError("category", "Category is required");
  if (!isValidDate(date)) throw validationError("date", "A valid date is required");
  if (!isNonEmptyString(location)) throw validationError("location", "Location is required");
  if (!isPositiveInt(total_seats)) {
    throw validationError("total_seats", "total_seats must be greater than 0");
  }
  if (!isNonNegativeNumber(price)) {
    throw validationError("price", "price must be 0 or greater");
  }

  return {
    title: title.trim(),
    description: description.trim(),
    category: category.trim(),
    date: date as string,
    location: location.trim(),
    total_seats: toNumber(total_seats),
    price: toNumber(price),
  };
};

const UPDATABLE_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price",
] as const;

export const extractUpdateFields = (
  body: Record<string, unknown>,
): Record<string, unknown> => {
  const fields: Record<string, unknown> = {};

  for (const field of UPDATABLE_FIELDS) {
    if (!(field in body) || body[field] === undefined) continue;
    const value = body[field];

    switch (field) {
      case "title":
      case "description":
      case "category":
      case "location":
        if (!isNonEmptyString(value)) {
          throw validationError(field, `${field} must be a non-empty string`);
        }
        fields[field] = value.trim();
        break;
      case "date":
        if (!isValidDate(value)) {
          throw validationError("date", "A valid date is required");
        }
        fields[field] = value;
        break;
      case "total_seats":
        if (!isPositiveInt(value)) {
          throw validationError("total_seats", "total_seats must be greater than 0");
        }
        fields[field] = toNumber(value);
        break;
      case "price":
        if (!isNonNegativeNumber(value)) {
          throw validationError("price", "price must be 0 or greater");
        }
        fields[field] = toNumber(value);
        break;
      default:
        break;
    }
  }

  return fields;
};