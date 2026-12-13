"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Flex, Form, Input, Typography } from "antd";
import type { InputRef } from "antd";
import { deliveryAddressSchema, deliveryPostcodeSchema } from "@config/deliveryAddress";
import type { DeliveryAddress } from "@config/deliveryAddress";
import { useTranslations } from "@/localization/useTranslations";

type Props = {
  initialAddress: DeliveryAddress | null;
  onReview: (address: DeliveryAddress) => void;
};

export function DeliveryAddressForm({ initialAddress, onReview }: Props) {
  const { delivery } = useTranslations("checkout").embedded;
  const [formError, setFormError] = useState(false);
  const nameInput = useRef<InputRef>(null);
  const required = { required: true, whitespace: true, message: delivery.required };

  useEffect(() => {
    if (initialAddress) nameInput.current?.focus();
  }, [initialAddress]);

  const handleFinish = (values: Omit<DeliveryAddress, "country">) => {
    const result = deliveryAddressSchema.safeParse({ ...values, country: "GB" });
    if (!result.success) {
      setFormError(true);
      return;
    }
    setFormError(false);
    onReview(result.data);
  };

  return (
    <Flex vertical gap={12} className="w-full max-w-xl">
      <Typography.Title level={3} className="m-0!">
        {delivery.title}
      </Typography.Title>
      <Typography.Text>{delivery.coverage}</Typography.Text>
      <Typography.Text>{delivery.requiredHint}</Typography.Text>
      <Form
        layout="vertical"
        initialValues={initialAddress ?? { line2: "" }}
        onFinish={handleFinish}
        requiredMark={false}
      >
        <Form.Item name="name" label={delivery.name} rules={[required]}>
          <Input ref={nameInput} size="large" maxLength={100} autoComplete="name" />
        </Form.Item>
        <Form.Item name="line1" label={delivery.line1} rules={[required]}>
          <Input size="large" maxLength={100} autoComplete="address-line1" />
        </Form.Item>
        <Form.Item name="line2" label={delivery.line2}>
          <Input size="large" maxLength={100} autoComplete="address-line2" />
        </Form.Item>
        <Form.Item name="city" label={delivery.city} rules={[required]}>
          <Input size="large" maxLength={100} autoComplete="address-level2" />
        </Form.Item>
        <Form.Item
          name="postcode"
          label={delivery.postcode}
          rules={[
            required,
            {
              validator: async (_, value: unknown) => {
                if (!deliveryPostcodeSchema.safeParse(value).success) {
                  throw new Error(delivery.invalidPostcode);
                }
              },
            },
          ]}
        >
          <Input size="large" maxLength={10} autoComplete="postal-code" />
        </Form.Item>
        <Typography.Text>{delivery.country}</Typography.Text>
        {formError ? <Alert type="error" showIcon title={delivery.invalidAddress} /> : null}
        <Flex className="mt-4">
          <Button type="primary" htmlType="submit" size="large">
            {delivery.review}
          </Button>
        </Flex>
      </Form>
    </Flex>
  );
}
