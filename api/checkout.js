module.exports = async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({success:false,error:"Method not allowed."});}
  // Fail closed until authenticated checkout, authoritative pricing, inventory reservation,
  // provider adapters and signed webhook reconciliation have all been implemented.
  return res.status(503).json({
    success:false,
    code:"CHECKOUT_NOT_ACTIVATED",
    error:"Checkout is not activated yet. Contact ARTS KE to arrange a purchase.",
    payment_status:"NOT_STARTED"
  });
};
