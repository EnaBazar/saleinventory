import MokamSettings from "../../models/mokam/MokamSettings.js";

const numberConfig = {
  purchase: {
    prefix: "purchasePrefix",
    counter: "purchaseCounter",
  },
  chalan: {
    prefix: "chalanPrefix",
    counter: "chalanCounter",
  },
  transfer: {
    prefix: "transferPrefix",
    counter: "transferCounter",
  },
  expense: {
    prefix: "expensePrefix",
    counter: "expenseCounter",
  },
};

export const generateMokamNumber = async (type) => {
  const config = numberConfig[type];

  if (!config) {
    throw new Error("Invalid Mokam number type.");
  }

  const settings = await MokamSettings.findOneAndUpdate(
    { settingKey: "MOKAM_MAIN" },
    { $inc: { [config.counter]: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  const prefix = settings[config.prefix] || type.toUpperCase();
  const counter = settings[config.counter];

  return `${prefix}-${String(counter).padStart(4, "0")}`;
};
