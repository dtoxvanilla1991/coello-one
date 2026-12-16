"use client";

import { useReducer, useEffect, useMemo, useRef, useState } from "react";
import { Button, Radio, Space, Typography, Row, Col, Flex, Modal, Table, Grid } from "antd";
import {
  ShoppingCartOutlined,
  ManOutlined,
  WomanOutlined,
  InfoCircleOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import type { ColumnsType } from "antd/es/table";
import { useAtomValue, useSetAtom } from "jotai";
import { ProductDetailShell } from "@/components/product/ProductDetailShell";
import { useInventoryAvailability } from "@/hooks/useInventoryAvailability";
import { cartItemsAtom, cartVariantId, incrementCartAtom } from "@/store/cartStore";
import { CartStorageNotice } from "@/components/bag/CartStorageNotice";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";
import { MAX_CART_ITEM_QUANTITY } from "@config/cart";
import type { Color, Gender, SizeGuideRow } from "./types";
import { useTranslations } from "@/localization/useTranslations";
import { formatMessage } from "@/localization/formatMessage";
import {
  DEFAULT_COLOR_NAME,
  DEFAULT_GENDER,
  DEFAULT_SIZE,
  PRODUCT_DATA,
  PRODUCT_NAME_SLUG,
  getImagesForColor,
  preloadImages,
} from "./constants";

const { Title, Text } = Typography;
const { useBreakpoint } = Grid;

const defaultGender = DEFAULT_GENDER;
const defaultColorName = DEFAULT_COLOR_NAME;
const defaultSize = DEFAULT_SIZE;

interface State {
  selectedGender: Gender;
  selectedColor: Color;
  selectedSize: string;
  mainImage: string;
}

type Action =
  | {
      type: "SET_GENDER";
      payload: { gender: Gender; color: Color; mainImage: string };
    }
  | { type: "SET_COLOR"; payload: Color }
  | { type: "SET_SIZE"; payload: string }
  | { type: "SET_IMAGE"; payload: string }
  | { type: "HYDRATE"; payload: State };

type OneSleeveClassicProps = {
  productData?: typeof PRODUCT_DATA;
};

const fallbackProduct = PRODUCT_DATA;

const defaultVariant = fallbackProduct.variants[defaultGender];
const defaultColor =
  defaultVariant.colors.find((color) => color.name === defaultColorName) ??
  defaultVariant.colors[0];

const initialState: State = {
  selectedGender: defaultGender,
  selectedColor: defaultColor,
  selectedSize: defaultSize,
  mainImage: fallbackProduct.images[0],
};

function productReducer(state: State, action: Action): State {
  switch (action.type) {
    case "SET_GENDER":
      return {
        ...state,
        selectedGender: action.payload.gender,
        selectedColor: action.payload.color,
        mainImage: action.payload.mainImage,
      };
    case "SET_COLOR":
      return {
        ...state,
        selectedColor: action.payload,
      };
    case "SET_SIZE":
      return {
        ...state,
        selectedSize: action.payload,
      };
    case "SET_IMAGE":
      return {
        ...state,
        mainImage: action.payload,
      };
    case "HYDRATE":
      return {
        ...action.payload,
        mainImage:
          state.selectedGender === action.payload.selectedGender &&
          state.selectedColor.name === action.payload.selectedColor.name
            ? state.mainImage
            : action.payload.mainImage,
      };
    default:
      return state;
  }
}

const OneSleeveClassic: React.FC<OneSleeveClassicProps> = ({ productData }) => {
  const product = productData ?? fallbackProduct;
  const [state, dispatch] = useReducer(productReducer, initialState);
  const { selectedGender, selectedColor, selectedSize, mainImage } = state;
  const productNameSlug = PRODUCT_NAME_SLUG;
  const searchParams = useSearchParams();
  const incrementCart = useSetAtom(incrementCartAtom);
  const cartItems = useAtomValue(cartItemsAtom);
  const cartStorageStatus = useCartStorageStatus();
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const mainImageRef = useRef<HTMLDivElement | null>(null);
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const productCopy = useTranslations("product");
  const deliveryCopy = useTranslations("home").salesBlock;
  const classicCopy = productCopy.classic;
  const selectedCartId = cartVariantId({
    productSlug: productNameSlug,
    fit: selectedGender,
    color: selectedColor.name,
    size: selectedSize,
  });
  const atCartLimit =
    cartStorageStatus === "ready" &&
    (cartItems.find((item) => item.id === selectedCartId)?.quantity ?? 0) >= MAX_CART_ITEM_QUANTITY;
  const availability = useInventoryAvailability({
    product: productNameSlug,
    fit: selectedGender,
    color: selectedColor.name,
    size: selectedSize,
  });

  const currentVariant = product.variants[selectedGender];

  const activeImages = useMemo(() => {
    return getImagesForColor(selectedColor.name, product.images);
  }, [product.images, selectedColor.name]);

  useEffect(() => {
    preloadImages(activeImages);
  }, [activeImages]);

  const sizeGuideColumns: ColumnsType<SizeGuideRow> = useMemo(
    () => [
      { title: classicCopy.size, dataIndex: "size", key: "size", align: "center" },
      {
        title: classicCopy.chest,
        dataIndex: "chest",
        key: "chest",
        align: "center",
      },
      {
        title: classicCopy.waist,
        dataIndex: "waist",
        key: "waist",
        align: "center",
      },
      {
        title: classicCopy.hips,
        dataIndex: "hips",
        key: "hips",
        align: "center",
      },
    ],
    [classicCopy],
  );

  useEffect(() => {
    // Ignore a router snapshot superseded by a newer history update.
    if (searchParams.toString() !== new URLSearchParams(window.location.search).toString()) {
      return;
    }

    const paramsGender = (searchParams?.get("gender") ?? "").toLowerCase();
    const genderFromQuery =
      paramsGender === "male" || paramsGender === "female"
        ? (paramsGender as Gender)
        : defaultGender;
    const variantFromQuery = product.variants[genderFromQuery];

    const colorParam = (searchParams?.get("color") ?? "").toLowerCase();
    const colorFromQuery =
      variantFromQuery.colors.find((color) => color.name.toLowerCase() === colorParam) ??
      variantFromQuery.colors.find((color) => color.name === defaultColorName) ??
      variantFromQuery.colors[0];

    const sizeParam = (searchParams?.get("size") ?? "").toUpperCase();
    const sizeFromQuery = product.sizes.includes(sizeParam) ? sizeParam : defaultSize;

    dispatch({
      type: "HYDRATE",
      payload: {
        selectedGender: genderFromQuery,
        selectedColor: colorFromQuery,
        selectedSize: sizeFromQuery,
        mainImage: getImagesForColor(colorFromQuery.name, product.images)[0],
      },
    });
  }, [searchParams, product]);

  const updateVariantUrl = (gender: Gender, color: Color, size: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("gender", gender);
    url.searchParams.set("color", color.name);
    url.searchParams.set("size", size);
    window.history.replaceState(null, "", url);
  };

  const handleGenderChange = (gender: Gender) => {
    const variant = product.variants[gender];
    const fallbackColor =
      variant.colors.find((color) => color.name === selectedColor.name) ??
      variant.colors.find((color) => color.name === defaultColorName) ??
      variant.colors[0];

    const nextImages = getImagesForColor(fallbackColor.name, product.images);

    dispatch({
      type: "SET_GENDER",
      payload: {
        gender,
        color: fallbackColor,
        mainImage: nextImages[0],
      },
    });
    updateVariantUrl(gender, fallbackColor, selectedSize);
  };

  const handleAddToBag = () => {
    const bagButton = document.getElementById("navbar-bag-button");
    const mainContainer = mainImageRef.current;
    const sourceImage = mainContainer?.querySelector("img");

    const priceValue = Number.parseFloat(product.price.replace(/[^0-9.]/g, "")) || 0;

    const cartItem = {
      productSlug: productNameSlug,
      name: product.name,
      image: mainImage,
      price: priceValue,
      size: selectedSize,
      color: selectedColor.name,
      fit: selectedGender,
    } as const;

    if (!incrementCart(cartItem)) return;

    if (
      !bagButton ||
      !mainContainer ||
      !sourceImage ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const clone = sourceImage.cloneNode(true) as HTMLImageElement;
    const imageRect = sourceImage.getBoundingClientRect();
    const bagRect = bagButton.getBoundingClientRect();

    Object.assign(clone.style, {
      position: "fixed",
      top: `${imageRect.top}px`,
      left: `${imageRect.left}px`,
      width: `${imageRect.width}px`,
      height: `${imageRect.height}px`,
      zIndex: "1000",
      borderRadius: "12px",
      pointerEvents: "none",
      transformOrigin: "center",
    });

    document.body.appendChild(clone);

    const finish = () => clone.remove();

    if (typeof clone.animate !== "function") {
      requestAnimationFrame(finish);
      return;
    }

    const imageCenterX = imageRect.left + imageRect.width / 2;
    const imageCenterY = imageRect.top + imageRect.height / 2;
    const bagCenterX = bagRect.left + bagRect.width / 2;
    const bagCenterY = bagRect.top + bagRect.height / 2;

    const translateX = bagCenterX - imageCenterX;
    const translateY = bagCenterY - imageCenterY;

    const animation = clone.animate(
      [
        { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 },
        {
          transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(0.25)`,
          opacity: 0.4,
        },
      ],
      {
        duration: 600,
        easing: "cubic-bezier(0.33, 1, 0.68, 1)",
        fill: "forwards",
      },
    );

    animation.finished.catch(() => undefined).finally(finish);
  };

  const genderControl = (
    <Radio.Group
      name={`${productNameSlug}-gender`}
      aria-label={classicCopy.fit}
      value={selectedGender}
      onChange={(event) => handleGenderChange(event.target.value as Gender)}
      optionType="button"
      buttonStyle="solid"
      className="w-full"
    >
      <Space>
        <Radio.Button
          value="male"
          className="inline-flex! h-11! min-w-24 items-center justify-center"
        >
          <Space size={8} align="center">
            <ManOutlined aria-hidden="true" />
            <span>{classicCopy.male}</span>
          </Space>
        </Radio.Button>
        <Radio.Button
          value="female"
          className="inline-flex! h-11! min-w-24 items-center justify-center"
        >
          <Space size={8} align="center">
            <WomanOutlined aria-hidden="true" />
            <span>{classicCopy.female}</span>
          </Space>
        </Radio.Button>
      </Space>
    </Radio.Group>
  );

  const handleColorChange = (value: string) => {
    const nextColor = currentVariant.colors.find((color) => color.name === value);
    if (nextColor) {
      const nextImages = getImagesForColor(nextColor.name, product.images);

      dispatch({ type: "SET_COLOR", payload: nextColor });
      dispatch({ type: "SET_IMAGE", payload: nextImages[0] });
      updateVariantUrl(selectedGender, nextColor, selectedSize);
    }
  };

  const handleSizeChange = (value: string) => {
    dispatch({ type: "SET_SIZE", payload: value });
    updateVariantUrl(selectedGender, selectedColor, value);
  };

  const handleOpenSizeGuide = () => setIsSizeGuideOpen(true);
  const handleCloseSizeGuide = () => setIsSizeGuideOpen(false);

  return (
    <ProductDetailShell>
      <Row gutter={[32, 32]}>
        <Col xs={24} md={14}>
          <Space orientation="vertical" className="w-full">
            <Flex ref={mainImageRef} className="relative aspect-square w-full">
              <Image
                src={mainImage}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="rounded-md object-cover"
                priority
              />
            </Flex>
            <Row gutter={8}>
              {activeImages.map((img, index) => (
                <Col span={8} key={index}>
                  <Flex
                    className={`relative aspect-square w-full cursor-pointer overflow-hidden rounded-md border-2 transition-colors hover:border-black ${
                      mainImage === img ? "border-black" : "border-transparent"
                    }`}
                    onClick={() => dispatch({ type: "SET_IMAGE", payload: img })}
                    role="button"
                    aria-pressed={mainImage === img}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        dispatch({ type: "SET_IMAGE", payload: img });
                      }
                    }}
                  >
                    <Image
                      src={img}
                      alt={formatMessage(classicCopy.thumbnail, {
                        product: product.name,
                        number: index + 1,
                      })}
                      fill
                      sizes="33vw"
                      className="object-cover"
                    />
                  </Flex>
                </Col>
              ))}
            </Row>
          </Space>
        </Col>
        <Col xs={24} md={10} className="md:pl-8!">
          <Space orientation="vertical" size="large" className="w-full px-4 pb-10 md:px-8">
            <Title level={2} className="tracking-wider uppercase">
              {product.name}
            </Title>
            <Text strong className="text-2xl">
              {product.price}
            </Text>

            <Flex vertical gap={4}>
              <Text strong>{deliveryCopy.title}</Text>
              <Text type="secondary">{deliveryCopy.description}</Text>
            </Flex>

            <Flex vertical gap={12}>
              <Text strong className="text-xs text-gray-500 uppercase">
                {classicCopy.fit}
              </Text>
              {genderControl}
            </Flex>

            <Flex vertical gap={12}>
              <Flex wrap="wrap" align="center" gap={16}>
                <Text strong>
                  {classicCopy.color.toUpperCase()}:{" "}
                  <span className="inline-block min-w-[7ch] font-normal">{selectedColor.name}</span>
                </Text>
                <Radio.Group
                  name={`${productNameSlug}-color`}
                  aria-label={classicCopy.color}
                  value={selectedColor.name}
                  onChange={(event) => handleColorChange(event.target.value)}
                  className="flex items-center"
                >
                  <Space size="middle">
                    {currentVariant.colors.map((color) => {
                      const isSelected = selectedColor.name === color.name;
                      const colorImages = getImagesForColor(color.name, product.images);

                      return (
                        <Radio.Button
                          key={color.name}
                          value={color.name}
                          aria-label={formatMessage(classicCopy.colorOption, { color: color.name })}
                          aria-checked={isSelected}
                          className="inline-flex! size-11! items-center justify-center rounded-full! border-0! bg-transparent! p-0! shadow-none! focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-black"
                          onMouseEnter={() => preloadImages(colorImages)}
                          onFocus={() => preloadImages(colorImages)}
                        >
                          <span
                            aria-hidden="true"
                            className={`block h-8 w-8 rounded-full border-2 transition-all duration-150 ${
                              color.swatchClass
                            } ${
                              isSelected
                                ? `border-white ring-2 ring-offset-1 ring-offset-white ${color.ringClass}`
                                : "border-gray-300 ring-0 ring-transparent ring-offset-0"
                            }`}
                          />
                        </Radio.Button>
                      );
                    })}
                  </Space>
                </Radio.Group>
              </Flex>
            </Flex>

            <Flex vertical gap={12}>
              <Text strong>{classicCopy.size.toUpperCase()}</Text>
              <Radio.Group
                name={`${productNameSlug}-size`}
                aria-label={classicCopy.size}
                value={selectedSize}
                onChange={(event) => handleSizeChange(event.target.value)}
                className="flex! w-full gap-2"
                optionType="button"
                buttonStyle="solid"
              >
                {product.sizes.map((size) => (
                  <Radio.Button
                    key={size}
                    value={size}
                    aria-label={formatMessage(classicCopy.sizeOption, { size })}
                    aria-checked={selectedSize === size}
                    className="flex! h-11! min-w-0 flex-1 items-center justify-center"
                  >
                    {size}
                  </Radio.Button>
                ))}
              </Radio.Group>
              <Text type="secondary" aria-live="polite">
                {productCopy.availability[availability]}
              </Text>
              {atCartLimit && (
                <Text aria-live="polite">
                  {formatMessage(productCopy.cartLimit, { quantity: MAX_CART_ITEM_QUANTITY })}
                </Text>
              )}
            </Flex>

            <CartStorageNotice />
            <Button
              type="link"
              size="small"
              icon={<InfoCircleOutlined aria-hidden="true" />}
              onClick={handleOpenSizeGuide}
              className="min-h-11! w-fit p-0!"
            >
              {classicCopy.sizeGuide}
            </Button>

            <Button
              type="primary"
              size="large"
              icon={<ShoppingCartOutlined aria-hidden="true" />}
              className="min-h-11! w-full bg-black text-white uppercase hover:bg-gray-800"
              onClick={handleAddToBag}
              disabled={
                availability === "unavailable" || atCartLimit || cartStorageStatus !== "ready"
              }
            >
              {classicCopy.addToBag}
            </Button>
          </Space>
        </Col>
      </Row>

      <Modal
        open={isSizeGuideOpen}
        onCancel={handleCloseSizeGuide}
        footer={null}
        centered={!isMobile}
        width={isMobile ? "100%" : 560}
        className={isMobile ? "max-w-full!" : undefined}
        closable={{ "aria-label": classicCopy.closeSizeGuide }}
        closeIcon={<CloseOutlined className="me-10 text-lg" />}
        title={selectedGender === "male" ? classicCopy.mensSizeGuide : classicCopy.womensSizeGuide}
      >
        <Table
          columns={sizeGuideColumns}
          dataSource={currentVariant.sizeGuide}
          pagination={false}
          size="small"
          rowKey="key"
        />
      </Modal>
    </ProductDetailShell>
  );
};

export default OneSleeveClassic;
